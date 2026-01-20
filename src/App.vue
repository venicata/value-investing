<script setup>
import { ref, onMounted, computed } from 'vue';
import { Search, Trash2, RefreshCw, PlusCircle, Settings, X, ChevronDown, ChevronRight, BarChart3 } from 'lucide-vue-next';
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
  return [...savedStocks.value].sort((a, b) => parseFloat(b.peterLynchScore) - parseFloat(a.peterLynchScore));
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
  // Use spread to create a plain object and avoid Proxy issues with IDB
  await dbService.saveStock({ ...currentStock.value });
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

const toggleExpand = async (ticker) => {
  if (expandedTickers.value.has(ticker)) {
    expandedTickers.value.delete(ticker);
  } else {
    expandedTickers.value.add(ticker);
    if (!historyData.value[ticker]) {
      historyData.value[ticker] = await dbService.getHistoryForTicker(ticker);
    }
  }
};

const refreshStock = async (t) => {
  loading.value = true;
  try {
    const data = await yahooService.fetchStockData(t, yahooCookie.value);
    await dbService.saveStock({ ...data });
    await loadSavedStocks();
    // Refresh history if expanded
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
  <div class="min-h-screen p-4 md:p-8 bg-gray-50">
    <div class="max-w-7xl mx-auto">
      <header class="mb-8 flex justify-between items-start">
        <div>
          <h1 class="text-3xl font-bold text-gray-900 mb-2 flex items-center gap-2">
            <BarChart3 class="text-blue-600" />
            Value Investing Tool
          </h1>
          <p class="text-gray-600">Analyze stocks using Peter Lynch & Value metrics</p>
        </div>
        <button @click="showSettings = !showSettings" class="p-2 text-gray-500 hover:text-blue-600 transition-colors bg-white rounded-full shadow-sm">
          <Settings class="w-6 h-6" />
        </button>
      </header>

      <!-- Settings Panel -->
      <div v-if="showSettings" class="mb-8 p-6 bg-white rounded-xl shadow-lg border border-blue-100">
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-lg font-bold">Settings</h3>
          <button @click="showSettings = false" class="text-gray-400 hover:text-gray-600">
            <X class="w-5 h-5" />
          </button>
        </div>
        <div class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Yahoo Finance Cookie</label>
            <textarea 
              v-model="yahooCookie" 
              rows="3"
              placeholder="Paste your Yahoo cookie here"
              class="w-full p-3 rounded-lg border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none font-mono text-xs"
            ></textarea>
          </div>
          <button @click="saveSettings" class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
            Save Settings
          </button>
        </div>
      </div>

      <!-- Search Bar -->
      <div class="flex gap-4 mb-8">
        <div class="relative flex-1">
          <Search class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input 
            v-model="ticker" 
            @keyup.enter="fetchStock"
            placeholder="Enter Ticker (e.g. NVDA, TSLA, AAPL)" 
            class="w-full pl-10 pr-4 py-3 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
          />
        </div>
        <button 
          @click="fetchStock"
          :disabled="loading"
          class="px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2 shadow-md transition-all"
        >
          <RefreshCw v-if="loading" class="animate-spin w-5 h-5" />
          {{ loading ? 'Loading...' : 'Fetch Data' }}
        </button>
      </div>

      <div v-if="error" class="mb-8 p-4 bg-red-50 text-red-700 rounded-lg border border-red-100">
        {{ error }}
      </div>

      <!-- Current Stock Details -->
      <div v-if="currentStock" class="mb-8 bg-white rounded-xl shadow-md border border-gray-100 overflow-hidden">
        <div class="p-6 border-b border-gray-100 flex justify-between items-center bg-blue-50">
          <div class="flex items-center gap-4">
            <div>
              <h2 class="text-2xl font-bold text-gray-900">{{ currentStock.ticker }}</h2>
              <p class="text-sm text-gray-500">Fetched: {{ new Date(currentStock.updatedAt).toLocaleString() }}</p>
            </div>
            <div class="px-4 py-2 bg-white rounded-lg border border-blue-200 shadow-sm">
              <span class="text-xs text-gray-500 block uppercase font-bold tracking-tighter">Peter Lynch Score</span>
              <span class="text-xl font-black text-blue-700">{{ currentStock.peterLynchScore }}</span>
            </div>
          </div>
          <button @click="saveCurrentStock" class="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 shadow-sm transition-all font-bold">
            <PlusCircle class="w-5 h-5" />
            Save to Portfolio
          </button>
        </div>
        
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 p-6 bg-white">
          <div class="space-y-4">
            <h3 class="font-bold text-gray-400 uppercase text-[10px] tracking-[2px]">Growth & Dividend</h3>
            <MetricCard label="Future EPS Growth" :value="currentStock.growthEstimate + '%'" />
            <MetricCard label="Div Yield" :value="currentStock.dividendYield + '%'" />
            <MetricCard label="PEG Ratio" :value="currentStock.peg" :class="getColorByValue(currentStock.peg, [-5, 1], [1, 1.5], [1.5, 500])" />
          </div>

          <div class="space-y-4">
            <h3 class="font-bold text-gray-400 uppercase text-[10px] tracking-[2px]">Valuation</h3>
            <MetricCard label="Trailing P/E" :value="currentStock.trailingPE" />
            <MetricCard label="Forward P/E" :value="currentStock.forwardPE" />
            <MetricCard label="Price/Book" :value="currentStock.pb" :class="getColorByValue(currentStock.pb, [-5, 1], [1, 2], [2, 500])" />
          </div>

          <div class="space-y-4">
            <h3 class="font-bold text-gray-400 uppercase text-[10px] tracking-[2px]">Profitability</h3>
            <MetricCard label="Profit Margin" :value="currentStock.profitMargin + '%'" :class="getColorByValue(currentStock.profitMargin, [10, 500], [3, 10], [-50, 3])" />
            <MetricCard label="ROE" :value="currentStock.roe + '%'" :class="getColorByValue(currentStock.roe, [10, 1000], [3, 10], [-50, 3])" />
            <MetricCard label="ROA" :value="currentStock.roa + '%'" :class="getColorByValue(currentStock.roa, [7, 1000], [3, 7], [-50, 3])" />
            <MetricCard label="ROIC" :value="currentStock.roic + '%'" :class="getColorByValue(currentStock.roic, [15, 500], [5, 15], [-500, 5])" />
          </div>

          <div class="space-y-4">
            <h3 class="font-bold text-gray-400 uppercase text-[10px] tracking-[2px]">Debt & Health</h3>
            <MetricCard label="Debt to Equity" :value="currentStock.debtToEquity + '%'" :class="getColorByValue(currentStock.debtToEquity, [0, 50], [50, 75], [75, 10000])" />
            <MetricCard label="Int. Coverage" :value="currentStock.interestCoverage" :class="getColorByValue(currentStock.interestCoverage, [8, 5000], [2, 8], [-5, 2])" />
            <MetricCard label="Debt to EBITDA" :value="currentStock.debtToEbitda" :class="getColorByValue(currentStock.debtToEbitda, [0, 2], [2, 4], [4, 500])" />
            <MetricCard label="Price to FCF" :value="currentStock.priceToFcf" :class="getColorByValue(currentStock.priceToFcf, [0, 10], [10, 20], [20, 500], [-100, -0.99])" />
          </div>
        </div>
      </div>

      <!-- Portfolio Table -->
      <div class="bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden">
        <div class="p-6 border-b border-gray-100 flex justify-between items-center">
          <h2 class="text-xl font-bold">Saved Portfolio (Sorted by Peter Lynch Score)</h2>
          <span class="text-xs text-gray-400 italic">* Click ticker to see history</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left">
            <thead>
              <tr class="bg-gray-100 text-gray-600 text-[10px] uppercase font-bold tracking-wider">
                <th class="px-6 py-4">Ticker</th>
                <th class="px-6 py-4">Lynch Score</th>
                <th class="px-6 py-4">PE (Fwd)</th>
                <th class="px-6 py-4">ROE</th>
                <th class="px-6 py-4">ROIC</th>
                <th class="px-6 py-4">D/E</th>
                <th class="px-6 py-4">P/FCF</th>
                <th class="px-6 py-4">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <template v-for="stock in sortedStocks" :key="stock.ticker">
                <tr class="hover:bg-blue-50/50 transition-colors group cursor-pointer" @click="toggleExpand(stock.ticker)">
                  <td class="px-6 py-4">
                    <div class="flex items-center gap-2">
                      <ChevronRight v-if="!expandedTickers.has(stock.ticker)" class="w-4 h-4 text-gray-400" />
                      <ChevronDown v-else class="w-4 h-4 text-blue-600" />
                      <span class="font-black text-blue-700">{{ stock.ticker }}</span>
                    </div>
                  </td>
                  <td class="px-6 py-4">
                    <span class="font-bold text-lg text-gray-800">{{ stock.peterLynchScore }}</span>
                  </td>
                  <td class="px-6 py-4 font-medium">{{ stock.forwardPE }}</td>
                  <td class="px-6 py-4">
                    <span :class="['px-2 py-0.5 rounded text-[11px] font-bold border shadow-sm', getColorByValue(stock.roe, [10, 1000], [3, 10], [-50, 3])]">
                      {{ stock.roe }}%
                    </span>
                  </td>
                  <td class="px-6 py-4">
                    <span :class="['px-2 py-0.5 rounded text-[11px] font-bold border shadow-sm', getColorByValue(stock.roic, [15, 500], [5, 15], [-500, 5])]">
                      {{ stock.roic }}%
                    </span>
                  </td>
                  <td class="px-6 py-4">
                    <span :class="['px-2 py-0.5 rounded text-[11px] font-bold border shadow-sm', getColorByValue(stock.debtToEquity, [0, 50], [50, 75], [75, 10000])]">
                      {{ stock.debtToEquity }}%
                    </span>
                  </td>
                  <td class="px-6 py-4">
                    <span :class="['px-2 py-0.5 rounded text-[11px] font-bold border shadow-sm', getColorByValue(stock.priceToFcf, [0, 10], [10, 20], [20, 500], [-100, -0.99])]">
                      {{ stock.priceToFcf }}
                    </span>
                  </td>
                  <td class="px-6 py-4">
                    <div class="flex gap-1" @click.stop>
                      <button @click="refreshStock(stock.ticker)" class="p-2 text-gray-400 hover:text-blue-600 hover:bg-white rounded-full transition-all">
                        <RefreshCw class="w-4 h-4" />
                      </button>
                      <button @click="deleteTicker(stock.ticker)" class="p-2 text-gray-400 hover:text-red-600 hover:bg-white rounded-full transition-all">
                        <Trash2 class="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
                
                <!-- History Expanded Section -->
                <tr v-if="expandedTickers.has(stock.ticker)" class="bg-gray-50/80">
                  <td colspan="8" class="px-12 py-4">
                    <div class="border-l-4 border-blue-200 pl-4 space-y-2">
                      <h4 class="text-xs font-bold text-gray-500 uppercase mb-2">Historical Records</h4>
                      <div v-for="entry in historyData[stock.ticker]" :key="entry.id" class="flex justify-between items-center text-xs py-2 border-b border-gray-100 last:border-0 hover:bg-white px-2 rounded">
                        <span class="text-gray-500 font-mono">{{ new Date(entry.updatedAt).toLocaleString() }}</span>
                        <div class="flex gap-6 font-bold">
                          <span>Lynch: <span class="text-blue-600">{{ entry.peterLynchScore }}</span></span>
                          <span>PE: {{ entry.forwardPE }}</span>
                          <span>ROIC: {{ entry.roic }}%</span>
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
              </template>
              
              <tr v-if="savedStocks.length === 0">
                <td colspan="8" class="px-6 py-12 text-center text-gray-400 italic">
                  No stocks in your portfolio yet. Search and fetch to add.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.group:hover .text-gray-400 {
  color: #2563eb;
}
</style>
