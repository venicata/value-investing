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
      
      // Помощна функция за намиране на първата не-нулева стойност в списък от ключове
      const getFirstValid = (keys, objs) => {
        for (const obj of objs) {
          for (const key of keys) {
            const val = getVal(key, obj);
            if (val !== null && val !== 0) return val;
          }
        }
        return 0;
      };

      // 1. EBIT, EBITDA, Operating Income, Pretax Income, Tax Provision
      // Взимаме базовите данни за TTM (Trailing Twelve Months) за по-сигурни изчисления
      const revenueTTM = getVal('financialData.totalRevenue') || 0;
      const opMarginTTM = getVal('financialData.operatingMargins') || 0;
      const ebitdaTTM = getVal('financialData.ebitda') || 0;

      // ИЗЧИСЛЯВАМЕ EBIT (чрез няколко източника за избягване на 0)
      const ebit = getFirstValid(['ebit', 'operatingIncome'], [incomeStmt, incomeStmtQ]) || 
                   (revenueTTM * opMarginTTM) || 
                   ebitdaTTM || 
                   0;

      const operatingIncome = getFirstValid(['operatingIncome', 'ebit'], [incomeStmt, incomeStmtQ]) || 
                              ebit;

      const ebitda = getFirstValid(['ebitda'], [incomeStmt, incomeStmtQ]) || 
                     ebitdaTTM || 
                     (ebit * 1.15) || 0;

      const pretaxIncome = getFirstValid(['incomeBeforeTax', 'pretaxIncome'], [incomeStmt, incomeStmtQ]) || 
                           ebit;

      const taxProvision = getFirstValid(['incomeTaxExpense', 'taxProvision', 'taxExpense'], [incomeStmt, incomeStmtQ]);
      
      // 2. Interest Expense
      // Опитваме се да намерим Interest Expense от няколко източника, включително новия TimeSeries fallback
      let interestExpense = Math.abs(
        getFirstValid(['interestExpense', 'interestExpenseNonOperating'], [incomeStmt, incomeStmtQ]) || 
        getVal('financialData.interestExpense') || 
        0
      );

      // Ако основното API връща 0, проверяваме TimeSeries override данните (ако ги има)
      if (interestExpense === 0 && result.customOverrides?.timeSeries) {
        const tsData = result.customOverrides.timeSeries;
        
        // Търсим annualInterestExpense или quarterlyInterestExpense
        const annualIE = tsData.find(ts => ts.meta?.type?.includes('annualInterestExpense'));
        const quarterlyIE = tsData.find(ts => ts.meta?.type?.includes('quarterlyInterestExpense'));
        
        // Взимаме последната налична стойност
        if (annualIE && annualIE.annualInterestExpense && annualIE.annualInterestExpense.length > 0) {
           const latest = annualIE.annualInterestExpense[annualIE.annualInterestExpense.length - 1];
           if (latest && latest.reportedValue) interestExpense = latest.reportedValue.raw || latest.reportedValue;
        } else if (quarterlyIE && quarterlyIE.quarterlyInterestExpense && quarterlyIE.quarterlyInterestExpense.length > 0) {
           // Ако имаме само тримесечни, вземаме последните 4 и ги сумираме (TTM)
           const quarters = quarterlyIE.quarterlyInterestExpense.slice(-4);
           interestExpense = quarters.reduce((sum, q) => sum + (q.reportedValue?.raw || q.reportedValue || 0), 0);
        }
      }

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

      // 5. Free Cash Flow
      const freeCashFlow = getVal('financialData.freeCashflow') || 
                           ((getVal('totalCashFromOperatingActivities', cashFlowStmt) || getVal('totalCashFromOperatingActivities', cashFlowStmtQ) || 0) + 
                            (getVal('capitalExpenditures', cashFlowStmt) || getVal('capitalExpenditures', cashFlowStmtQ) || 0)) || 
                           0;

      // --- КРАЙНИ ИЗЧИСЛЕНИЯ (Вашите формули) ---

      // Debt to Equity %
      const debtToEquity = totalEquity > 0 ? (totalDebt / totalEquity) * 100 : 0;

      // Interest Coverage Ratio (EBIT / Interest Expense)
      const interestCoverage = interestExpense > 0 ? (ebit / interestExpense) : (ebit > 0 ? 100 : 0);

      // Debt to EBITDA (Total Debt / EBITDA)
      const debtToEbitda = ebitda !== 0 ? (totalDebt / ebitda) : 0;

      // Price to Free Cash Flow (Market Cap / FCF)
      const priceToFcf = freeCashFlow !== 0 ? (marketCap / freeCashFlow) : 0;

      // ROIC (Return on Invested Capital) - по вашата формула
      // ROIC = (operatingIncome * (1 - Tax Rate)) / (Total Debt + Total Equity)
      const taxRate = (pretaxIncome > 0 && taxProvision > 0) ? (taxProvision / pretaxIncome) : 0.21;
      const investedCapital = totalDebt + totalEquity;
      const roic = investedCapital > 0 ? (operatingIncome * (1 - taxRate)) / investedCapital : 0;

      // --- Други метрики ---
      const trailingPE = getVal('summaryDetail.trailingPE') || 0;
      const forwardPE = getVal('summaryDetail.forwardPE') || trailingPE;
      const dividendYield = (getVal('summaryDetail.dividendYield') || 0) * 100;
      
      // Growth Estimate - приоритетно търсим 5-годишната прогноза (5y Expected), тъй като тя е най-важна за PEG и Peter Lynch
      let growthEstimate = 0;
      
      if (result.earningsTrend?.trend) {
        const fiveYearGrowth = result.earningsTrend.trend.find(t => t.period === '+5y');
        if (fiveYearGrowth && fiveYearGrowth.growth?.raw) {
          growthEstimate = fiveYearGrowth.growth.raw * 100;
        }
      }

      // Ако няма 5-годишна прогноза, пробваме други източници като fallback
      if (growthEstimate === 0) {
        growthEstimate = (getVal('defaultKeyStatistics.earningsQuarterlyGrowth') || 
                          getVal('financialData.revenueGrowth') || 
                          getVal('financialData.earningsGrowth') || 0) * 100;
      }
      
      // Peter Lynch Score: (Growth + Div Yield) / Forward PE
      const peterLynchScore = forwardPE > 0 ? (growthEstimate + dividendYield) / forwardPE : 0;

      // PEG Ratio - Yahoo често го връща като 0 или null, ако липсва го смятаме: PE / Growth
      // Yahoo's defaultKeyStatistics.pegRatio е точно "5yr expected"
      let peg = getVal('defaultKeyStatistics.pegRatio') || getVal('summaryDetail.pegRatio') || 0;
      if ((!peg || peg === 0) && forwardPE > 0 && growthEstimate > 0) {
        peg = forwardPE / growthEstimate;
      }

      // СЪБИРАМЕ ВСИЧКИ ПАРАМЕТРИ ЗА ДЕБЪГ
      const rawMetrics = {
        CALCULATED_FOR_APP: {
          ebit_used: ebit,
          operating_income_used: operatingIncome,
          ebitda_used: ebitda,
          interest_expense_used: interestExpense,
          tax_rate_used: (taxRate * 100).toFixed(2) + '%',
          invested_capital: investedCapital
        },
        summary: summary,
        stats: stats,
        financials: financials,
        incomeStatement: incomeStmt,
        incomeStatementQuarterly: incomeStmtQ,
        balanceSheet: balanceSheet,
        balanceSheetQuarterly: balanceSheetQ,
        cashFlow: cashFlowStmt,
        cashFlowQuarterly: cashFlowStmtQ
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
