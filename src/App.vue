<script setup>
import { ref, onMounted, computed } from 'vue';
import { Search, Trash2, RefreshCw, PlusCircle, Settings, X, ChevronDown, ChevronRight, BarChart3, History, Star } from 'lucide-vue-next';
import { yahooService } from './services/yahooService';
import { dbService } from './services/dbService';
import { getColorByValue } from './utils/colors';
import MetricCard from './components/MetricCard.vue';

const ticker = ref('');
const yahooCookie = ref(localStorage.getItem('yahoo_cookie') || '');
const showSettings = ref(false);
const loading = ref(false);
const currentStock = ref(null);
const savedStocks = ref([]);
const expandedTickers = ref(new Set());
const historyData = ref({});
const error = ref('');

const sortedStocks = computed(() => {
  return [...savedStocks.value].sort((a, b) => {
    // 1. Първо сортираме по Любими (true първо)
    if (a.isFavorite && !b.isFavorite) return -1;
    if (!a.isFavorite && b.isFavorite) return 1;
    
    // 2. След това по Peter Lynch Score
    return parseFloat(b.peterLynchScore) - parseFloat(a.peterLynchScore);
  });
});

const saveSettings = () => {
  localStorage.setItem('yahoo_cookie', yahooCookie.value);
  showSettings.value = false;
};

const fetchStock = async () => {
  if (!ticker.value) return;
  loading.value = true;
  error.value = '';
  try {
    const data = await yahooService.fetchStockData(ticker.value.toUpperCase(), yahooCookie.value);
    currentStock.value = data;
  } catch (e) {
    error.value = 'Failed to fetch data. Check your cookie or ticker.';
    console.error(e);
  } finally {
    loading.value = false;
  }
};

const saveCurrentStock = async () => {
  if (!currentStock.value) return;
  
  // Проверяваме дали вече имаме този тикер в любими, за да запазим статуса
  const existing = savedStocks.value.find(s => s.ticker === currentStock.value.ticker);
  const stockToSave = { 
    ...currentStock.value, 
    isFavorite: existing ? existing.isFavorite : false 
  };
  
  await dbService.saveStock(stockToSave);
  await loadSavedStocks();
  currentStock.value = null;
  ticker.value = '';
};

const loadSavedStocks = async () => {
  savedStocks.value = await dbService.getAllLatest();
};

const deleteTicker = async (ticker) => {
  if (confirm(`Delete all history for ${ticker}?`)) {
    await dbService.deleteTickerHistory(ticker);
    await loadSavedStocks();
  }
};

const toggleFavorite = async (stock) => {
  const newStatus = !stock.isFavorite;
  await dbService.toggleFavorite(stock.ticker, newStatus);
  await loadSavedStocks();
};

const toggleExpand = async (ticker) => {
  if (expandedTickers.value.has(ticker)) {
    expandedTickers.value.delete(ticker);
  } else {
    expandedTickers.value.add(ticker);
    historyData.value[ticker] = await dbService.getHistoryForTicker(ticker);
  }
};

const refreshStock = async (t) => {
  loading.value = true;
  try {
    const data = await yahooService.fetchStockData(t, yahooCookie.value);
    
    // Запазваме статуса "Любими" при рефреш
    const existing = savedStocks.value.find(s => s.ticker === t);
    const stockToSave = { 
      ...data, 
      isFavorite: existing ? existing.isFavorite : false 
    };
    
    await dbService.saveStock(stockToSave);
    await loadSavedStocks();
    if (expandedTickers.value.has(t)) {
      historyData.value[t] = await dbService.getHistoryForTicker(t);
    }
  } catch (e) {
    console.error(e);
  } finally {
    loading.value = false;
  }
};

onMounted(loadSavedStocks);
</script>

<template>
  <div class="min-h-screen p-4 md:p-8 bg-gray-50 font-sans">
    <div class="max-w-7xl mx-auto">
      <header class="mb-8 flex justify-between items-start">
        <div>
          <h1 class="text-3xl font-bold text-gray-900 mb-2 flex items-center gap-2">
            <BarChart3 class="text-blue-600 w-8 h-8" />
            Value Investing Pro
          </h1>
          <p class="text-gray-600">Advanced analyzer based on Peter Lynch criteria</p>
          <p class="text-[10px] font-bold text-blue-500 mt-1 uppercase tracking-widest bg-blue-50 px-2 py-1 rounded inline-block">
            Formula: (Future Growth + Div Yield) / Forward P/E
          </p>
        </div>
        <button @click="showSettings = !showSettings" class="p-2 text-gray-500 hover:text-blue-600 transition-colors bg-white rounded-full shadow-sm border border-gray-100">
          <Settings class="w-6 h-6" />
        </button>
      </header>

      <!-- Settings Panel -->
      <div v-if="showSettings" class="mb-8 p-6 bg-white rounded-xl shadow-lg border border-blue-100">
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-lg font-bold">Proxy Settings</h3>
          <button @click="showSettings = false" class="text-gray-400 hover:text-gray-600">
            <X class="w-5 h-5" />
          </button>
        </div>
        <div class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Yahoo Finance Cookie</label>
            <textarea v-model="yahooCookie" rows="3" class="w-full p-3 rounded-lg border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none font-mono text-xs"></textarea>
          </div>
          <button @click="saveSettings" class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-bold transition-all">Save Settings</button>
        </div>
      </div>

      <!-- Search Bar -->
      <div class="flex gap-4 mb-8">
        <div class="relative flex-1">
          <Search class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input v-model="ticker" @keyup.enter="fetchStock" placeholder="Enter Ticker (e.g. NVDA, TSLA, AAPL)" class="w-full pl-10 pr-4 py-3 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm" />
        </div>
        <button @click="fetchStock" :disabled="loading" class="px-8 py-3 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2 shadow-md transition-all">
          <RefreshCw v-if="loading" class="animate-spin w-5 h-5" />
          {{ loading ? 'Analyzing...' : 'Fetch Data' }}
        </button>
      </div>

      <div v-if="error" class="mb-8 p-4 bg-red-50 text-red-700 rounded-lg border border-red-100">
        {{ error }}
      </div>

      <!-- Current Stock Details -->
      <div v-if="currentStock" class="mb-8 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden">
        <div class="p-6 border-b border-gray-100 flex justify-between items-center bg-gradient-to-r from-blue-50 to-white">
          <div class="flex items-center gap-6">
            <div>
              <h2 class="text-3xl font-black text-gray-900 leading-none">{{ currentStock.ticker }}</h2>
              <p class="text-xs text-gray-400 mt-1 uppercase font-bold tracking-widest">Fetched: {{ new Date(currentStock.updatedAt).toLocaleString() }}</p>
            </div>
            <div class="h-12 w-[1px] bg-gray-200"></div>
            <div class="flex flex-col">
              <span class="text-[10px] text-gray-400 uppercase font-black tracking-tighter">Peter Lynch Score</span>
              <span class="text-3xl font-black text-blue-600">{{ currentStock.peterLynchScore }}</span>
            </div>
          </div>
          <button @click="saveCurrentStock" class="flex items-center gap-2 px-8 py-4 bg-green-600 text-white rounded-xl hover:bg-green-700 shadow-lg transform hover:scale-105 transition-all font-black uppercase text-sm">
            <PlusCircle class="w-5 h-5" />
            Save to Portfolio
          </button>
        </div>
        
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 p-8">
          <div class="space-y-4">
            <h3 class="font-black text-gray-400 uppercase text-[10px] tracking-[2px] mb-4">Growth & Dividend</h3>
            <MetricCard label="Future EPS Growth" :value="currentStock.growthEstimate + '%'" />
            <MetricCard label="Div Yield" :value="currentStock.dividendYield + '%'" />
            <MetricCard label="PEG Ratio" :value="currentStock.peg" :class="getColorByValue(currentStock.peg, [-5, 1], [1, 1.5], [1.5, 500])" />
          </div>

          <div class="space-y-4">
            <h3 class="font-black text-gray-400 uppercase text-[10px] tracking-[2px] mb-4">Valuation</h3>
            <MetricCard label="Trailing P/E" :value="currentStock.trailingPE" />
            <MetricCard label="Forward P/E" :value="currentStock.forwardPE" />
            <MetricCard label="Price/Book" :value="currentStock.pb" :class="getColorByValue(currentStock.pb, [-5, 1], [1, 2], [2, 500])" />
          </div>

          <div class="space-y-4">
            <h3 class="font-black text-gray-400 uppercase text-[10px] tracking-[2px] mb-4">Profitability</h3>
            <MetricCard label="Profit Margin" :value="currentStock.profitMargin + '%'" :class="getColorByValue(currentStock.profitMargin, [10, 500], [3, 10], [-50, 3])" />
            <MetricCard label="ROE" :value="currentStock.roe + '%'" :class="getColorByValue(currentStock.roe, [10, 1000], [3, 10], [-50, 3])" />
            <MetricCard label="ROIC" :value="currentStock.roic + '%'" :class="getColorByValue(currentStock.roic, [15, 500], [5, 15], [-500, 5])" />
          </div>

          <div class="space-y-4">
            <h3 class="font-black text-gray-400 uppercase text-[10px] tracking-[2px] mb-4">Debt & Health</h3>
            <MetricCard label="Debt to Equity" :value="currentStock.debtToEquity + '%'" :class="getColorByValue(currentStock.debtToEquity, [0, 50], [50, 75], [75, 10000])" />
            <MetricCard label="Int. Coverage" :value="currentStock.interestCoverage" :class="getColorByValue(currentStock.interestCoverage, [8, 5000], [2, 8], [-5, 2])" />
            <MetricCard label="Debt to EBITDA" :value="currentStock.debtToEbitda" :class="getColorByValue(currentStock.debtToEbitda, [0, 2], [2, 4], [4, 500])" />
            <MetricCard label="Price to FCF" :value="currentStock.priceToFcf" :class="getColorByValue(currentStock.priceToFcf, [0, 10], [10, 20], [20, 500], [-100, -0.99])" />
          </div>
        </div>
      </div>

      <!-- Portfolio Table -->
      <div class="bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden">
        <div class="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
          <h2 class="text-xl font-black text-gray-800 uppercase tracking-tight">Saved Portfolio</h2>
          <div class="flex items-center gap-2 text-xs font-bold text-gray-400 bg-white px-3 py-1 rounded-full border border-gray-200">
            <Star class="w-3 h-3 text-yellow-400 fill-yellow-400" />
            Sorted by Favorites & Lynch Score
          </div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-white text-gray-400 text-[10px] uppercase font-black tracking-widest border-b border-gray-100">
                <th class="px-6 py-5">Ticker</th>
                <th class="px-6 py-5">Lynch Score</th>
                <th class="px-6 py-5">D/E</th>
                <th class="px-6 py-5">Int. Cov.</th>
                <th class="px-6 py-5">D/EBITDA</th>
                <th class="px-6 py-5">P/FCF</th>
                <th class="px-6 py-5">ROIC</th>
                <th class="px-6 py-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-50">
              <template v-for="stock in sortedStocks" :key="stock.ticker">
                <tr class="hover:bg-blue-50/30 transition-colors group cursor-pointer" @click="toggleExpand(stock.ticker)">
                  <td class="px-6 py-4">
                    <div class="flex items-center gap-3">
                      <button @click.stop="toggleFavorite(stock)" class="focus:outline-none transition-transform hover:scale-110">
                        <Star :class="['w-5 h-5', stock.isFavorite ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300 hover:text-yellow-200']" />
                      </button>
                      <div class="p-1 rounded bg-gray-100 group-hover:bg-blue-100 transition-colors ml-1">
                        <ChevronRight v-if="!expandedTickers.has(stock.ticker)" class="w-4 h-4 text-gray-400" />
                        <ChevronDown v-else class="w-4 h-4 text-blue-600" />
                      </div>
                      <span class="font-black text-blue-700 text-lg">{{ stock.ticker }}</span>
                    </div>
                  </td>
                  <td class="px-6 py-4">
                    <span class="font-black text-xl text-gray-900">{{ stock.peterLynchScore }}</span>
                  </td>
                  <td class="px-6 py-4">
                    <span :class="['px-2 py-1 rounded-md text-[11px] font-black border', getColorByValue(stock.debtToEquity, [0, 50], [50, 75], [75, 10000])]">{{ stock.debtToEquity }}%</span>
                  </td>
                  <td class="px-6 py-4">
                    <span :class="['px-2 py-1 rounded-md text-[11px] font-black border', getColorByValue(stock.interestCoverage, [8, 5000], [2, 8], [-5, 2])]">{{ stock.interestCoverage }}</span>
                  </td>
                  <td class="px-6 py-4">
                    <span :class="['px-2 py-1 rounded-md text-[11px] font-black border', getColorByValue(stock.debtToEbitda, [0, 2], [2, 4], [4, 500])]">{{ stock.debtToEbitda }}</span>
                  </td>
                  <td class="px-6 py-4">
                    <span :class="['px-2 py-1 rounded-md text-[11px] font-black border', getColorByValue(stock.priceToFcf, [0, 10], [10, 20], [20, 500], [-100, -0.99])]">{{ stock.priceToFcf }}</span>
                  </td>
                  <td class="px-6 py-4">
                    <span :class="['px-2 py-1 rounded-md text-[11px] font-black border', getColorByValue(stock.roic, [15, 500], [5, 15], [-500, 5])]">{{ stock.roic }}%</span>
                  </td>
                  <td class="px-6 py-4 text-right" @click.stop>
                    <div class="flex justify-end gap-2">
                      <button @click="refreshStock(stock.ticker)" class="p-2 text-gray-400 hover:text-blue-600 hover:bg-white rounded-lg transition-all border border-transparent hover:border-gray-100 shadow-sm"><RefreshCw class="w-4 h-4" /></button>
                      <button @click="deleteTicker(stock.ticker)" class="p-2 text-gray-400 hover:text-red-600 hover:bg-white rounded-lg transition-all border border-transparent hover:border-gray-100 shadow-sm"><Trash2 class="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
                
                <!-- Full History Expanded View -->
                <tr v-if="expandedTickers.has(stock.ticker)">
                  <td colspan="8" class="p-0">
                    <div class="bg-gray-50/50 p-6 border-y border-gray-100">
                      <div class="flex items-center gap-2 mb-4">
                        <History class="w-4 h-4 text-gray-400" />
                        <h4 class="text-xs font-black text-gray-500 uppercase tracking-widest">Full History Records</h4>
                      </div>
                      <div class="grid grid-cols-1 gap-2">
                        <div v-for="entry in historyData[stock.ticker]" :key="entry.id" class="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-wrap gap-y-4 items-center justify-between hover:border-blue-200 transition-all">
                          <div class="w-full md:w-auto">
                            <span class="text-[10px] font-black text-gray-400 block uppercase mb-1">{{ new Date(entry.updatedAt).toLocaleString() }}</span>
                            <span class="text-sm font-black text-blue-600">Score: {{ entry.peterLynchScore }}</span>
                          </div>
                          <div class="flex flex-wrap gap-4 text-[10px] font-bold text-gray-600">
                            <div class="flex flex-col"><span>D/E</span><span :class="getColorByValue(entry.debtToEquity, [0, 50], [50, 75], [75, 10000])" class="rounded px-1 border mt-0.5">{{ entry.debtToEquity }}%</span></div>
                            <div class="flex flex-col"><span>Int.Cov</span><span :class="getColorByValue(entry.interestCoverage, [8, 5000], [2, 8], [-5, 2])" class="rounded px-1 border mt-0.5">{{ entry.interestCoverage }}</span></div>
                            <div class="flex flex-col"><span>D/EBITDA</span><span :class="getColorByValue(entry.debtToEbitda, [0, 2], [2, 4], [4, 500])" class="rounded px-1 border mt-0.5">{{ entry.debtToEbitda }}</span></div>
                            <div class="flex flex-col"><span>P/FCF</span><span :class="getColorByValue(entry.priceToFcf, [0, 10], [10, 20], [20, 500], [-100, -0.99])" class="rounded px-1 border mt-0.5">{{ entry.priceToFcf }}</span></div>
                            <div class="flex flex-col"><span>ROIC</span><span :class="getColorByValue(entry.roic, [15, 500], [5, 15], [-500, 5])" class="rounded px-1 border mt-0.5">{{ entry.roic }}%</span></div>
                            <div class="flex flex-col"><span>PE (F)</span><span class="mt-0.5">{{ entry.forwardPE }}</span></div>
                            <div class="flex flex-col"><span>Growth</span><span class="mt-0.5">{{ entry.growthEstimate }}%</span></div>
                            <div class="flex flex-col"><span>Div.Y</span><span class="mt-0.5">{{ entry.dividendYield }}%</span></div>
                            <div class="flex flex-col"><span>ROE</span><span class="mt-0.5">{{ entry.roe }}%</span></div>
                            <div class="flex flex-col"><span>Margin</span><span class="mt-0.5">{{ entry.profitMargin }}%</span></div>
                            <div class="flex flex-col"><span>PEG</span><span class="mt-0.5">{{ entry.peg }}</span></div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
              </template>
              <tr v-if="savedStocks.length === 0"><td colspan="8" class="px-6 py-16 text-center text-gray-400 italic font-medium">No stocks in your portfolio. Use the analyzer above to add.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.font-black { font-weight: 900; }
</style>
