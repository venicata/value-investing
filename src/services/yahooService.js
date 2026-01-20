import axios from 'axios';

// Нашето собствено локално прокси
const PROXY_URL = 'http://localhost:3000/api/quote';

export const yahooService = {
  async fetchStockData(ticker, cookie = '') {
    try {
      // ПРАВИЛНО: Заявката отива към порт 3000
      const response = await axios.get(`${PROXY_URL}/${ticker}`, {
        headers: {
          'x-yahoo-cookie': cookie
        }
      });

      const result = response.data?.quoteSummary?.result?.[0];
      if (!result) throw new Error('No data found');

      const val = (obj, key) => obj?.[key]?.raw || 0;

      const summary = result.summaryDetail || {};
      const stats = result.defaultKeyStatistics || {};
      const financials = result.financialData || {};
      const income = result.incomeStatementHistory?.incomeStatementHistory?.[0] || {};
      const balance = result.balanceSheetHistory?.balanceSheetStatements?.[0] || {};
      const cashFlow = result.cashflowStatementHistory?.cashflowStatements?.[0] || {};

      // Mapping
      const marketCap = val(summary, 'marketCap');
      const trailingPE = val(summary, 'trailingPE');
      const forwardPE = val(summary, 'forwardPE') || trailingPE;
      
      const profitMargin = val(financials, 'profitMargins') * 100;
      const roe = val(financials, 'returnOnEquity') * 100;
      const roa = val(financials, 'returnOnAssets') * 100;
      
      const growthEstimate = val(financials, 'revenueGrowth') * 100; 
      const dividendYield = val(summary, 'dividendYield') * 100;

      const totalDebt = val(financials, 'totalDebt');
      const totalEquity = val(balance, 'totalStockholderEquity');
      const operatingIncome = val(income, 'operatingIncome');
      const interestExpense = Math.abs(val(income, 'interestExpense'));
      const pretaxIncome = val(income, 'incomeBeforeTax');
      const taxProvision = val(income, 'incomeTaxExpense');
      
      const freeCashFlow = val(cashFlow, 'totalCashFromOperatingActivities') - val(cashFlow, 'capitalExpenditures');
      
      // Ratios
      const debtToEquity = totalEquity ? (totalDebt / totalEquity) * 100 : 0;
      const interestCoverage = interestExpense ? (operatingIncome / interestExpense) : 0;
      const debtToEbitda = val(financials, 'ebitda') ? (totalDebt / val(financials, 'ebitda')) : 0;
      const priceToFcf = freeCashFlow ? (marketCap / freeCashFlow) : 0;
      
      const investedCapital = totalDebt + totalEquity;
      
      // ROIC Fix
      let roic = 0;
      if (investedCapital > 0) {
        const taxRate = pretaxIncome ? (taxProvision / pretaxIncome) : 0.21;
        roic = (operatingIncome * (1 - taxRate)) / investedCapital;
      }

      // Peter Lynch Score
      let peterLynchScore = 0;
      if (forwardPE > 0) {
        peterLynchScore = (growthEstimate + dividendYield) / forwardPE;
      }

      return {
        ticker,
        growthEstimate: growthEstimate.toFixed(2),
        dividendYield: dividendYield.toFixed(2),
        trailingPE: trailingPE.toFixed(2),
        forwardPE: forwardPE.toFixed(2),
        debtToEquity: debtToEquity.toFixed(2),
        profitMargin: profitMargin.toFixed(2),
        roe: roe.toFixed(2),
        roa: roa.toFixed(2),
        peg: val(stats, 'pegRatio').toFixed(2),
        pb: val(stats, 'priceToBook').toFixed(2),
        evToEbitda: val(stats, 'enterpriseToEbitda').toFixed(2),
        interestCoverage: interestCoverage.toFixed(2),
        debtToEbitda: debtToEbitda.toFixed(2),
        priceToFcf: priceToFcf.toFixed(2),
        roic: (roic * 100).toFixed(2),
        peterLynchScore: peterLynchScore.toFixed(2),
        marketCap,
        updatedAt: new Date().toISOString()
      };
    } catch (error) {
      console.error('Yahoo Service Error:', error);
      throw error;
    }
  }
};
