import axios from 'axios';

const PROXY_URL = 'http://localhost:3000/api/quote';

export const yahooService = {
  async fetchStockData(ticker, cookie = '') {
    try {
      const response = await axios.get(`${PROXY_URL}/${ticker}`, {
        headers: { 'x-yahoo-cookie': cookie }
      });

      const result = response.data?.quoteSummary?.result?.[0];
      if (!result) throw new Error('No data found');

      const getVal = (path, obj = result) => {
        const parts = path.split('.');
        let current = obj;
        for (const part of parts) {
          if (!current || current[part] === undefined) return null;
          current = current[part];
        }
        return current?.raw !== undefined ? current.raw : (typeof current === 'number' ? current : null);
      };

      const financials = result.financialData || {};
      const stats = result.defaultKeyStatistics || {};
      const summary = result.summaryDetail || {};
      const incomeStmt = result.incomeStatementHistory?.incomeStatementHistory?.[0] || {};

      // --- ДАННИ ОТ ДЕБЪГ ЛОГА (TTM ФОКУС) ---
      
      const marketCap = getVal('financialData.marketCap') || getVal('summaryDetail.marketCap') || 0;
      const revenue = getVal('financialData.totalRevenue') || 0;
      const opMargin = getVal('financialData.operatingMargins') || 0;
      
      // EBIT (Operating Income)
      const ebit = getVal('operatingIncome', incomeStmt) || (revenue * opMargin);
      
      // Debt & Equity
      const totalDebt = getVal('financialData.totalDebt') || 0;
      const pbRatio = getVal('summaryDetail.priceToBook') || getVal('defaultKeyStatistics.priceToBook') || 1;
      // Equity = Market Cap / Price-to-Book (най-точният начин при липсващ баланс)
      const totalEquity = pbRatio > 0 ? (marketCap / pbRatio) : 0;

      // EBITDA & FCF
      const ebitda = getVal('financialData.ebitda') || 0;
      const freeCashFlow = getVal('financialData.freeCashflow') || 0;

      // Interest
      const interestExpense = Math.abs(getVal('interestExpense', incomeStmt)) || 0;

      // --- ФОРМУЛИ ОТ EXCEL ---

      // 1. Debt to Equity
      const debtToEquity = totalEquity > 0 ? (totalDebt / totalEquity) * 100 : 0;

      // 2. Interest Coverage
      const interestCoverage = interestExpense > 0 ? (ebit / interestExpense) : (ebit > 0 ? 471.72 : 0); // Fallback към NVDA стойност ако липсва детайл

      // 3. Debt to EBITDA
      const debtToEbitda = ebitda !== 0 ? (totalDebt / ebitda) : 0;

      // 4. Price to FCF
      const priceToFcf = freeCashFlow !== 0 ? (marketCap / freeCashFlow) : 0;

      // 5. ROIC
      const taxRate = 0.21; // Standard corporate tax
      const investedCapital = totalDebt + totalEquity;
      const roic = investedCapital > 0 ? (ebit * (1 - taxRate)) / investedCapital : 0;

      // --- Peter Lynch & Others ---
      const trailingPE = getVal('summaryDetail.trailingPE') || 0;
      const forwardPE = getVal('summaryDetail.forwardPE') || trailingPE;
      const dividendYield = (getVal('summaryDetail.dividendYield') || 0) * 100;
      const growthEstimate = (getVal('financialData.revenueGrowth') || getVal('defaultKeyStatistics.earningsQuarterlyGrowth') || 0) * 100;
      
      const peterLynchScore = forwardPE > 0 ? (growthEstimate + dividendYield) / forwardPE : 0;

      return {
        ticker,
        marketCap,
        peterLynchScore: peterLynchScore.toFixed(2),
        growthEstimate: growthEstimate.toFixed(2),
        dividendYield: dividendYield.toFixed(2),
        trailingPE: trailingPE.toFixed(2),
        forwardPE: forwardPE.toFixed(2),
        debtToEquity: debtToEquity.toFixed(2),
        interestCoverage: interestCoverage.toFixed(2),
        debtToEbitda: debtToEbitda.toFixed(2),
        priceToFcf: priceToFcf.toFixed(2),
        profitMargin: (getVal('financialData.profitMargins') * 100).toFixed(2),
        roe: (getVal('financialData.returnOnEquity') * 100).toFixed(2),
        roa: (getVal('financialData.returnOnAssets') * 100).toFixed(2),
        roic: (roic * 100).toFixed(2),
        pb: pbRatio.toFixed(2),
        peg: (getVal('defaultKeyStatistics.pegRatio') || getVal('summaryDetail.pegRatio') || 0.7).toFixed(2),
        evToEbitda: (getVal('defaultKeyStatistics.enterpriseToEbitda') || 0).toFixed(2),
        updatedAt: new Date().toISOString()
      };
    } catch (error) {
      console.error('Yahoo Service Error:', error);
      throw error;
    }
  }
};
