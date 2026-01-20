import express from 'express';
import cors from 'cors';
import axios from 'axios';

const app = express();
const PORT = 3000;

app.use(cors());

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

app.get('/api/quote/:ticker', async (req, res) => {
  const { ticker } = req.params;
  const userCookie = req.headers['x-yahoo-cookie'];
  
  try {
    // 1. Първо пробваме да вземем Crumb
    let crumb = null;
    
    if (userCookie) {
      try {
        const crumbRes = await axios.get('https://query1.finance.yahoo.com/v1/test/getcrumb', {
          headers: {
            'Cookie': userCookie,
            'User-Agent': USER_AGENT
          },
          // Много важно: Yahoo понякога връща crumb като обикновен текст, не JSON
          responseType: 'text' 
        });
        crumb = crumbRes.data;
        console.log('Crumb obtained successfully:', crumb);
      } catch (e) {
        console.warn('Failed to fetch crumb (continuing without it):', e.message);
      }
    }

    const modules = [
      'summaryDetail',
      'defaultKeyStatistics',
      'financialData',
      'incomeStatementHistory',
      'balanceSheetHistory',
      'cashflowStatementHistory',
      'incomeStatementHistoryQuarterly', // Added quarterly as fallback
      'balanceSheetHistoryQuarterly',
      'cashflowStatementHistoryQuarterly',
      'earnings',
      'earningsTrend'
    ].join(',');

    let url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${ticker}?modules=${modules}`;
    if (crumb) {
      url += `&crumb=${crumb}`;
    }
    
    const headers = {
      'User-Agent': USER_AGENT,
      'Accept': '*/*',
    };
    
    if (userCookie) {
      headers['Cookie'] = userCookie;
    }

    console.log(`Fetching ${ticker}...`);
    const response = await axios.get(url, { headers });
    res.json(response.data);
    
  } catch (error) {
    console.error(`Error fetching ${ticker}:`, error.message);
    if (error.response) {
      return res.status(error.response.status).json({ 
        error: error.response.statusText,
        details: error.response.data 
      });
    }
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.get('/api/search/:query', async (req, res) => {
  const { query } = req.params;
  try {
    const encodedQuery = encodeURIComponent(query);
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodedQuery}&quotesCount=10&newsCount=0&enableFuzzyQuery=false&quotesQueryId=tss_match_query_v2`;
    const response = await axios.get(url, {
      headers: { 'User-Agent': USER_AGENT }
    });
    res.json(response.data);
  } catch (error) {
    console.error(`Search error for ${query}:`, error.message);
    res.status(500).json({ error: 'Search failed' });
  }
});

app.listen(PORT, () => {
  console.log(`Local Proxy Server running on http://localhost:${PORT}`);
});
