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
      
      // Извличаме историческите данни (годишни и тримесечни за fallback)
      const incomeStmt = result.incomeStatementHistory?.incomeStatementHistory?.[0] || {};
      const incomeStmtQ = result.incomeStatementHistoryQuarterly?.incomeStatementHistory?.[0] || {};
      const balanceSheet = result.balanceSheetHistory?.balanceSheetStatements?.[0] || {};
      const balanceSheetQ = result.balanceSheetHistoryQuarterly?.balanceSheetStatements?.[0] || {};
      const cashFlowStmt = result.cashflowStatementHistory?.cashflowStatements?.[0] || {};
      const cashFlowStmtQ = result.cashflowStatementHistoryQuarterly?.cashflowStatements?.[0] || {};

      // --- ДАННИ ОТ ДЕБЪГ ЛОГА И EXCEL REFERENCE ---
      
      const marketCap = getVal('financialData.marketCap') || getVal('summaryDetail.marketCap') || 0;
      const revenue = getVal('financialData.totalRevenue') || 0;
      const opMargin = getVal('financialData.operatingMargins') || 0;
      
      // 1. EBIT (Earnings Before Interest and Taxes)
      const ebit = getVal('ebit', incomeStmt) || 
                   getVal('ebit', incomeStmtQ) ||
                   getVal('operatingIncome', incomeStmt) || 
                   getVal('operatingIncome', incomeStmtQ) ||
                   (revenue * opMargin) || 
                   0;
      
      // 2. Interest Expense
      // Търсим динамично всяко поле, което съдържа "interest" и "expense", за по-голяма гъвкавост
      const findInterest = (obj) => {
        if (!obj || Object.keys(obj).length === 0) return 0;
        const keys = Object.keys(obj);
        // Първо търсим точно съвпадение за разход
        const expenseKey = keys.find(k => k.toLowerCase().includes('interest') && k.toLowerCase().includes('expense'));
        if (expenseKey) return getVal(expenseKey, obj);
        // Ако няма, търсим каквото и да е поле с "interest" (може да е нетно)
        const anyInterestKey = keys.find(k => k.toLowerCase().includes('interest'));
        if (anyInterestKey) return getVal(anyInterestKey, obj);
        return 0;
      };

      const interestExpense = Math.abs(
        findInterest(incomeStmt) || 
        findInterest(incomeStmtQ) || 
        0
      );

      // 3. Debt
      const totalDebt = getVal('financialData.totalDebt') || 
                        ((getVal('longTermDebt', balanceSheet) || getVal('longTermDebt', balanceSheetQ) || 0) + 
                         (getVal('shortLongTermDebt', balanceSheet) || getVal('shortLongTermDebt', balanceSheetQ) || 0)) || 
                        0;
      
      // 4. Equity
      let totalEquity = getVal('totalStockholderEquity', balanceSheet) || 
                        getVal('totalStockholderEquity', balanceSheetQ) ||
                        (getVal('defaultKeyStatistics.bookValue') * getVal('defaultKeyStatistics.sharesOutstanding')) || 
                        0;
      
      // Fallback за Equity чрез Market Cap / PB
      if (!totalEquity || totalEquity === 0) {
        const pbRatio = getVal('summaryDetail.priceToBook') || getVal('defaultKeyStatistics.priceToBook') || 0;
        totalEquity = pbRatio > 0 ? (marketCap / pbRatio) : 0;
      }

      // 5. EBITDA
      const ebitda = getVal('financialData.ebitda') || 
                     (ebit + (getVal('depreciation', cashFlowStmt) || getVal('depreciation', cashFlowStmtQ) || 0)) || 
                     (ebit * 1.2) || 
                     0;

      // 6. Free Cash Flow
      const freeCashFlow = getVal('financialData.freeCashflow') || 
                           ((getVal('totalCashFromOperatingActivities', cashFlowStmt) || getVal('totalCashFromOperatingActivities', cashFlowStmtQ) || 0) + 
                            (getVal('capitalExpenditures', cashFlowStmt) || getVal('capitalExpenditures', cashFlowStmtQ) || 0)) || 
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

      // СЪБИРАМЕ ВСИЧКИ ПАРАМЕТРИ ЗА ДЕБЪГ (като в Excel notes)
      const rawMetrics = {
        summary: summary,
        stats: stats,
        financials: financials,
        incomeStatement: incomeStmt,
        balanceSheet: balanceSheet,
        cashFlow: cashFlowStmt
      };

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
        updatedAt: new Date().toISOString(),
        rawMetrics // Добавяме суровите данни тук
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
