import axios from 'axios';

const PROXY_URL = 'http://localhost:3000/api/quote';
const SEARCH_URL = 'http://localhost:3000/api/search';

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
      
      // Извличаме историческите данни (годишни)
      const incomeStmt = result.incomeStatementHistory?.incomeStatementHistory?.[0] || {};
      const balanceSheet = result.balanceSheetHistory?.balanceSheetStatements?.[0] || {};
      const cashFlowStmt = result.cashflowStatementHistory?.cashflowStatements?.[0] || {};

      // --- ДАННИ ОТ ДЕБЪГ ЛОГА И EXCEL REFERENCE ---
      
      const marketCap = getVal('financialData.marketCap') || getVal('summaryDetail.marketCap') || 0;
      const revenue = getVal('financialData.totalRevenue') || 0;
      const opMargin = getVal('financialData.operatingMargins') || 0;
      
      // 1. EBIT (Earnings Before Interest and Taxes)
      // Пробваме директно EBIT, после Operating Income, после изчисляваме от Revenue * Margin
      const ebit = getVal('ebit', incomeStmt) || 
                   getVal('operatingIncome', incomeStmt) || 
                   (revenue * opMargin) || 
                   0;
      
      // 2. Interest Expense
      // Обикновено е отрицателно число в Yahoo, взимаме абсолютна стойност
      const interestExpense = Math.abs(getVal('interestExpense', incomeStmt)) || 0;

      // 3. Debt
      // Взимаме Total Debt от financialData или събираме от баланса
      const totalDebt = getVal('financialData.totalDebt') || 
                        ((getVal('longTermDebt', balanceSheet) || 0) + (getVal('shortLongTermDebt', balanceSheet) || 0)) || 
                        0;
      
      // 4. Equity
      // Взимаме Total Stockholder Equity или изчисляваме от Book Value
      let totalEquity = getVal('totalStockholderEquity', balanceSheet) || 
                         (getVal('defaultKeyStatistics.bookValue') * getVal('defaultKeyStatistics.sharesOutstanding')) || 
                         0;
      
      // Fallback за Equity чрез Market Cap / PB
      if (!totalEquity || totalEquity === 0) {
        const pbRatio = getVal('summaryDetail.priceToBook') || getVal('defaultKeyStatistics.priceToBook') || 0;
        totalEquity = pbRatio > 0 ? (marketCap / pbRatio) : 0;
      }

      // 5. EBITDA
      // Пробваме financialData, после изчисляваме (EBIT + Depreciation/Amortization)
      const ebitda = getVal('financialData.ebitda') || 
                     (ebit + (getVal('depreciation', cashFlowStmt) || 0)) || 
                     (ebit * 1.2) || // Груба оценка ако всичко друго липсва
                     0;

      // 6. Free Cash Flow
      const freeCashFlow = getVal('financialData.freeCashflow') || 
                           ((getVal('totalCashFromOperatingActivities', cashFlowStmt) || 0) + (getVal('capitalExpenditures', cashFlowStmt) || 0)) || 
                           0;

      // --- КРАЙНИ ИЗЧИСЛЕНИЯ (Вашите формули) ---

      // Debt to Equity %
      const debtToEquity = totalEquity > 0 ? (totalDebt / totalEquity) * 100 : 0;

      // Interest Coverage Ratio (EBIT / Interest Expense)
      // Ако няма лихви, но има EBIT, считаме го за отлично покритие (напр. 100)
      const interestCoverage = interestExpense > 0 ? (ebit / interestExpense) : (ebit > 0 ? 100 : 0);

      // Debt to EBITDA (Total Debt / EBITDA)
      const debtToEbitda = ebitda !== 0 ? (totalDebt / ebitda) : 0;

      // Price to Free Cash Flow (Market Cap / FCF)
      const priceToFcf = freeCashFlow !== 0 ? (marketCap / freeCashFlow) : 0;

      // ROIC (Return on Invested Capital)
      // ROIC = (EBIT * (1 - Tax Rate)) / (Total Debt + Total Equity)
      const taxProvision = getVal('incomeTaxExpense', incomeStmt) || 0;
      const pretaxIncome = getVal('incomeBeforeTax', incomeStmt) || 0;
      const taxRate = (pretaxIncome > 0 && taxProvision > 0) ? (taxProvision / pretaxIncome) : 0.21; // 21% default tax rate
      
      const investedCapital = totalDebt + totalEquity;
      const roic = investedCapital > 0 ? (ebit * (1 - taxRate)) / investedCapital : 0;

      // --- Други метрики ---
      const trailingPE = getVal('summaryDetail.trailingPE') || 0;
      const forwardPE = getVal('summaryDetail.forwardPE') || trailingPE;
      const dividendYield = (getVal('summaryDetail.dividendYield') || 0) * 100;
      
      // Growth Estimate - пробваме няколко източника
      let growthEstimate = (getVal('defaultKeyStatistics.earningsQuarterlyGrowth') || 
                             getVal('financialData.revenueGrowth') || 
                             getVal('financialData.earningsGrowth') || 0) * 100;
      
      // Ако все още е 0, пробваме от earningsTrend (ако съществува)
      if (growthEstimate === 0 && result.earningsTrend?.trend) {
        const fiveYearGrowth = result.earningsTrend.trend.find(t => t.period === '+5y');
        if (fiveYearGrowth && fiveYearGrowth.growth?.raw) {
          growthEstimate = fiveYearGrowth.growth.raw * 100;
        }
      }
      
      // Peter Lynch Score: (Growth + Div Yield) / Forward PE
      const peterLynchScore = forwardPE > 0 ? (growthEstimate + dividendYield) / forwardPE : 0;

      // PEG Ratio - Yahoo често го връща като 0 или null, ако липсва го смятаме: PE / Growth
      let peg = getVal('defaultKeyStatistics.pegRatio') || getVal('summaryDetail.pegRatio') || 0;
      if ((!peg || peg === 0) && forwardPE > 0 && growthEstimate > 0) {
        peg = forwardPE / growthEstimate;
      }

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
        profitMargin: ((getVal('financialData.profitMargins') || 0) * 100).toFixed(2),
        roe: ((getVal('financialData.returnOnEquity') || 0) * 100).toFixed(2),
        roa: ((getVal('financialData.returnOnAssets') || 0) * 100).toFixed(2),
        roic: (roic * 100).toFixed(2),
        pb: (getVal('summaryDetail.priceToBook') || getVal('defaultKeyStatistics.priceToBook') || 0).toFixed(2),
        peg: peg.toFixed(2),
        evToEbitda: (getVal('defaultKeyStatistics.enterpriseToEbitda') || 0).toFixed(2),
        updatedAt: new Date().toISOString()
      };
    } catch (error) {
      console.error('Yahoo Service Error:', error);
      throw error;
    }
  },

  async searchAutocomplete(query) {
    if (!query || query.length < 2) return [];
    try {
      const response = await axios.get(`${SEARCH_URL}/${query}`);
      return response.data?.quotes || [];
    } catch (error) {
      console.error('Autocomplete Error:', error);
      return [];
    }
  }
};
