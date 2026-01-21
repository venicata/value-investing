<script setup>
import { ref, onMounted, computed } from 'vue';
import { Search, Trash2, RefreshCw, PlusCircle, Settings, X, ChevronDown, ChevronRight, BarChart3, History, Star, FileText, Save } from 'lucide-vue-next';
import { yahooService } from './services/yahooService';
import { dbService } from './services/dbService';
import { getColorByValue } from './utils/colors';
import { tooltips } from './utils/tooltips';
import MetricCard from './components/MetricCard.vue';
import InfoTooltip from './components/InfoTooltip.vue';

const ticker = ref('');
const suggestions = ref([]);
const showSuggestions = ref(false);
const showRawData = ref(false);

const yahooCookie = ref(localStorage.getItem('yahoo_cookie') || '');
const showSettings = ref(false);
const loading = ref(false);
const currentStock = ref(null);
const savedStocks = ref([]);
const expandedTickers = ref(new Set());
const visibleNotePanels = ref(new Set());
const historyData = ref({});
const expandedRawHistory = ref(new Set());
const stockNotes = ref({});
const error = ref('');

const toggleRawHistory = (id) => {
  if (expandedRawHistory.value.has(id)) {
    expandedRawHistory.value.delete(id);
  } else {
    expandedRawHistory.value.add(id);
  }
};

let debounceTimer = null;
const fetchSuggestions = async () => {
  // Почистваме входа - само латински букви
  ticker.value = ticker.value.replace(/[^a-zA-Z]/g, '');

  if (ticker.value.length < 2) {
    suggestions.value = [];
    showSuggestions.value = false;
    return;
  }
  
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(async () => {
    const results = await yahooService.searchAutocomplete(ticker.value);
    suggestions.value = results.filter(q => q.quoteType === 'EQUITY');
    showSuggestions.value = suggestions.value.length > 0;
  }, 500);
};

const selectTicker = (symbol) => {
  ticker.value = symbol;
  showSuggestions.value = false;
  fetchStock();
};

const hideSuggestions = () => {
  setTimeout(() => {
    showSuggestions.value = false;
  }, 200);
};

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
  ticker.value = ticker.value.toUpperCase().replace(/[^A-Z]/g, '');
  if (ticker.value.length < 2) {
    error.value = 'Please enter at least 2 Latin letters.';
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const data = await yahooService.fetchStockData(ticker.value, yahooCookie.value);
    currentStock.value = data;
    
    // Ако тикерът вече съществува в портфолиото, записваме автоматично новия запис
    const isExisting = savedStocks.value.some(s => s.ticker === data.ticker);
    if (isExisting) {
      await saveCurrentStock(false); // Запазваме без да затваряме изгледа
    }
  } catch (e) {
    error.value = 'Failed to fetch data. Check your cookie or ticker.';
    console.error(e);
  } finally {
    loading.value = false;
  }
};

const saveCurrentStock = async (clearView = true) => {
  if (!currentStock.value) return;
  
  // Проверяваме дали вече имаме този тикер в любими, за да запазим статуса
  const existing = savedStocks.value.find(s => s.ticker === currentStock.value.ticker);
  const stockToSave = { 
    ...currentStock.value, 
    isFavorite: existing ? existing.isFavorite : false,
    note: existing ? existing.note : ''
  };
  
  await dbService.saveStock(stockToSave);
  await loadSavedStocks();
  
  if (clearView) {
    currentStock.value = null;
    ticker.value = '';
  }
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
    visibleNotePanels.value.delete(ticker); // Close note panel when collapsing
  } else {
    expandedTickers.value.add(ticker);
    historyData.value[ticker] = await dbService.getHistoryForTicker(ticker);
    // Initialize note from the latest saved stock data
    const savedStock = savedStocks.value.find(s => s.ticker === ticker);
    if (savedStock) {
      stockNotes.value[ticker] = savedStock.note || '';
    }
  }
};

const openNote = (ticker) => {
  if (!expandedTickers.value.has(ticker)) {
    toggleExpand(ticker);
  }
  
  if (visibleNotePanels.value.has(ticker)) {
    visibleNotePanels.value.delete(ticker);
  } else {
    visibleNotePanels.value.add(ticker);
  }
};

const saveNote = async (ticker) => {
  const note = stockNotes.value[ticker];
  await dbService.saveNote(ticker, note);
  await loadSavedStocks(); // Refresh to update local state
  // Optional: Show success feedback
};

const refreshStock = async (t) => {
  loading.value = true;
  try {
    const data = await yahooService.fetchStockData(t, yahooCookie.value);
    
    // Запазваме статуса "Любими" при рефреш
    const existing = savedStocks.value.find(s => s.ticker === t);
    const stockToSave = { 
      ...data, 
      isFavorite: existing ? existing.isFavorite : false,
      note: existing ? existing.note : ''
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
                <div class="flex items-center gap-2 mt-1">
                  <p class="text-[10px] font-bold text-blue-500 uppercase tracking-widest bg-blue-50 px-2 py-1 rounded inline-block">
                    Formula: (Future Growth + Div Yield) / Forward P/E
                  </p>
                  <InfoTooltip :content="tooltips.peterLynch" />
                </div>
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
          <input 
            v-model="ticker" 
            @input="fetchSuggestions"
            @keyup.enter="fetchStock" 
            @focus="showSuggestions = suggestions.length > 0"
            @blur="hideSuggestions"
            placeholder="Enter Ticker (e.g. NVDA, TSLA, AAPL)" 
            class="w-full pl-10 pr-4 py-3 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm" 
          />
          
          <!-- Autocomplete Suggestions -->
          <div v-if="showSuggestions" class="absolute z-50 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-xl overflow-hidden">
            <div 
              v-for="s in suggestions" 
              :key="s.symbol" 
              @click="selectTicker(s.symbol)"
              class="px-4 py-3 hover:bg-blue-50 cursor-pointer border-b border-gray-50 last:border-0 flex justify-between items-center"
            >
              <div class="flex flex-col">
                <span class="font-bold text-gray-900">{{ s.symbol }}</span>
                <span class="text-xs text-gray-500 truncate max-w-[200px]">{{ s.shortname || s.longname }}</span>
              </div>
              <div class="text-[10px] font-black text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded uppercase">{{ s.exchDisp }}</div>
            </div>
          </div>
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
             <div v-if="currentStock" class="mb-8 bg-white rounded-xl shadow-xl border border-gray-100">
               <div class="p-6 border-b border-gray-100 flex justify-between items-center bg-gradient-to-r from-blue-50 to-white rounded-t-xl">
                 <div class="flex items-center gap-6">
                   <div class="flex items-center gap-2">
  <div>
                       <h2 class="text-3xl font-black text-gray-900 leading-none">{{ currentStock.ticker }}</h2>
                       <p class="text-xs text-gray-400 mt-1 uppercase font-bold tracking-widest">Fetched: {{ new Date(currentStock.updatedAt).toLocaleString() }}</p>
                     </div>
                     <button @click="showRawData = !showRawData" class="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all ml-2" title="Toggle Debug Data">
                       <History v-if="!showRawData" class="w-5 h-5" />
                       <X v-else class="w-5 h-5" />
                     </button>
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

               <!-- Raw Debug Data (Expandable) -->
               <div v-if="showRawData" class="p-8 bg-gray-900 text-gray-300 border-b border-gray-800">
                 <div class="flex items-center justify-between mb-6">
                   <h3 class="text-blue-400 font-black uppercase tracking-widest text-xs flex items-center gap-2">
                     <History class="w-4 h-4" />
                     Raw Yahoo Finance Data (3-Column View)
                   </h3>
                   <span class="text-[10px] text-gray-500 font-mono">Use for verification against Excel</span>
                 </div>
                 
                 <div class="space-y-8">
                   <div v-for="(data, section) in currentStock.rawMetrics" :key="section">
                     <h4 class="text-white font-bold text-[10px] mb-3 uppercase bg-gray-800 px-2 py-1 rounded inline-block">{{ section }}</h4>
                     <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-1">
                       <template v-for="(val, key) in data" :key="key">
                         <div v-if="val !== null && typeof val !== 'object'" class="flex justify-between text-[10px] border-b border-gray-800/50 pb-0.5">
                           <span class="text-gray-500">{{ key }}:</span>
                           <span class="font-mono text-blue-300">{{ val }}</span>
                         </div>
                         <div v-else-if="val && typeof val === 'object' && val.raw !== undefined" class="flex justify-between text-[10px] border-b border-gray-800/50 pb-0.5">
                           <span class="text-gray-500">{{ key }}:</span>
                           <span class="font-mono text-green-400">{{ val.raw }}</span>
                         </div>
                       </template>
                     </div>
                   </div>
                 </div>
               </div>
               
               <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 p-8">
                <div class="space-y-4">
                  <h3 class="font-black text-gray-400 uppercase text-[10px] tracking-[2px] mb-4">Growth & Dividend</h3>
                  <MetricCard label="Future EPS Growth" :value="currentStock.growthEstimate + '%'" />
                  <MetricCard label="Div Yield" :value="currentStock.dividendYield + '%'" :info="tooltips.dividendYield" />
                  <MetricCard label="PEG Ratio" :value="currentStock.peg" :class="getColorByValue(currentStock.peg, [-5, 1], [1, 1.5], [1.5, 500])" :info="tooltips.peg" />
                </div>

                <div class="space-y-4">
                  <h3 class="font-black text-gray-400 uppercase text-[10px] tracking-[2px] mb-4">Valuation</h3>
                  <MetricCard label="Trailing P/E" :value="currentStock.trailingPE" />
                  <MetricCard label="Forward P/E" :value="currentStock.forwardPE" :info="tooltips.forwardPE" />
                  <MetricCard label="Price/Book" :value="currentStock.pb" :class="getColorByValue(currentStock.pb, [-5, 1], [1, 2], [2, 500])" :info="tooltips.pb" />
                </div>

                <div class="space-y-4">
                  <h3 class="font-black text-gray-400 uppercase text-[10px] tracking-[2px] mb-4">Profitability</h3>
                  <MetricCard label="Profit Margin" :value="currentStock.profitMargin + '%'" :class="getColorByValue(currentStock.profitMargin, [10, 500], [3, 10], [-50, 3])" :info="tooltips.profitMargin" />
                  <MetricCard label="ROE" :value="currentStock.roe + '%'" :class="getColorByValue(currentStock.roe, [10, 1000], [3, 10], [-50, 3])" :info="tooltips.roe" />
                  <MetricCard label="ROIC" :value="currentStock.roic + '%'" :class="getColorByValue(currentStock.roic, [15, 500], [5, 15], [-500, 5])" :info="tooltips.roic" />
                </div>

                <div class="space-y-4">
                  <h3 class="font-black text-gray-400 uppercase text-[10px] tracking-[2px] mb-4">Debt & Health</h3>
                  <MetricCard label="Debt to Equity" :value="currentStock.debtToEquity + '%'" :class="getColorByValue(currentStock.debtToEquity, [0, 50], [50, 75], [75, 10000])" :info="tooltips.debtToEquity" />
                  <MetricCard label="Int. Coverage" :value="currentStock.interestCoverage" :class="getColorByValue(currentStock.interestCoverage, [8, 5000], [2, 8], [-5, 2])" :info="tooltips.interestCoverage" />
                  <MetricCard label="Debt to EBITDA" :value="currentStock.debtToEbitda" :class="getColorByValue(currentStock.debtToEbitda, [0, 2], [2, 4], [4, 500])" :info="tooltips.debtToEbitda" />
                  <MetricCard label="Price to FCF" :value="currentStock.priceToFcf" :class="getColorByValue(currentStock.priceToFcf, [0, 10], [10, 20], [20, 500], [-100, -0.99])" :info="tooltips.priceToFcf" />
                </div>
              </div>
      </div>

             <!-- Portfolio Table -->
             <div class="bg-white rounded-xl shadow-xl border border-gray-100">
               <div class="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50 rounded-t-xl">
                 <h2 class="text-xl font-black text-gray-800 uppercase tracking-tight">Saved Portfolio</h2>
                 <div class="flex items-center gap-2 text-xs font-bold text-gray-400 bg-white px-3 py-1 rounded-full border border-gray-200">
                   <Star class="w-3 h-3 text-yellow-400 fill-yellow-400" />
                   Sorted by Favorites & Lynch Score
                 </div>
               </div>
              <div class="overflow-x-auto md:overflow-visible pb-32 md:pb-0">
                <table class="w-full text-left border-collapse min-w-[900px]">
                  <thead>
                    <tr class="bg-white text-gray-400 text-[10px] uppercase font-black tracking-widest border-b border-gray-100">
                      <th class="px-3 py-2 sticky left-0 bg-white z-20 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">Ticker</th>
                      <th class="px-3 py-2 whitespace-nowrap">Lynch Score <InfoTooltip :content="tooltips.peterLynch" placement="bottom" /></th>
                      <th class="px-3 py-2 whitespace-nowrap">D/E <InfoTooltip :content="tooltips.debtToEquity" placement="bottom" /></th>
                      <th class="px-3 py-2 whitespace-nowrap">Int. Cov. <InfoTooltip :content="tooltips.interestCoverage" placement="bottom" /></th>
                      <th class="px-3 py-2 whitespace-nowrap">D/EBITDA <InfoTooltip :content="tooltips.debtToEbitda" placement="bottom" /></th>
                      <th class="px-3 py-2 whitespace-nowrap">P/FCF <InfoTooltip :content="tooltips.priceToFcf" placement="bottom" /></th>
                      <th class="px-3 py-2 whitespace-nowrap">ROIC <InfoTooltip :content="tooltips.roic" placement="bottom" /></th>
                      <th class="px-3 py-2 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-50">
                    <template v-for="stock in sortedStocks" :key="stock.ticker">
                      <tr class="hover:bg-blue-50/30 transition-colors group cursor-pointer border-t border-gray-50" @click="toggleExpand(stock.ticker)">
                        <td class="px-3 py-2 sticky left-0 bg-white group-hover:bg-blue-50/30 transition-colors z-20 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
                          <div class="flex items-center gap-3">
                            <button @click.stop="toggleFavorite(stock)" class="focus:outline-none transition-transform hover:scale-110">
                              <Star :class="['w-5 h-5', stock.isFavorite ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300 hover:text-yellow-200']" />
                            </button>
                            <div class="p-1 rounded bg-gray-100 group-hover:bg-blue-100 transition-colors ml-1">
                              <ChevronRight v-if="!expandedTickers.has(stock.ticker)" class="w-4 h-4 text-gray-400" />
                              <ChevronDown v-else class="w-4 h-4 text-blue-600" />
                            </div>
                            <span class="font-black text-blue-700 text-base">{{ stock.ticker }}</span>
                          </div>
                        </td>
                        <td class="px-3 py-2 whitespace-nowrap">
                    <span class="font-black text-lg text-gray-900">{{ stock.peterLynchScore }}</span>
                  </td>
                  <td class="px-3 py-2">
                    <span :class="['px-2 py-1 rounded-md text-[11px] font-black border', getColorByValue(stock.debtToEquity, [0, 50], [50, 75], [75, 10000])]">{{ stock.debtToEquity }}%</span>
                  </td>
                  <td class="px-3 py-2">
                    <span :class="['px-2 py-1 rounded-md text-[11px] font-black border', getColorByValue(stock.interestCoverage, [8, 5000], [2, 8], [-5, 2])]">{{ stock.interestCoverage }}</span>
                  </td>
                  <td class="px-3 py-2">
                    <span :class="['px-2 py-1 rounded-md text-[11px] font-black border', getColorByValue(stock.debtToEbitda, [0, 2], [2, 4], [4, 500])]">{{ stock.debtToEbitda }}</span>
                  </td>
                  <td class="px-3 py-2">
                    <span :class="['px-2 py-1 rounded-md text-[11px] font-black border', getColorByValue(stock.priceToFcf, [0, 10], [10, 20], [20, 500], [-100, -0.99])]">{{ stock.priceToFcf }}</span>
                  </td>
                  <td class="px-3 py-2">
                    <span :class="['px-2 py-1 rounded-md text-[11px] font-black border', getColorByValue(stock.roic, [15, 500], [5, 15], [-500, 5])]">{{ stock.roic }}%</span>
                  </td>
                  <td class="px-3 py-2 text-right whitespace-nowrap" @click.stop>
                    <div class="flex justify-end gap-2">
                      <button @click="openNote(stock.ticker)" class="p-2 text-gray-400 hover:text-yellow-600 hover:bg-yellow-50 rounded-lg transition-all border border-transparent hover:border-yellow-100 shadow-sm" :class="{'text-yellow-500 bg-yellow-50 border-yellow-100': stock.note}" title="Add/View Note">
                        <FileText class="w-4 h-4" :class="{'fill-yellow-100': stock.note}" />
                      </button>
                      <button @click="refreshStock(stock.ticker)" class="p-2 text-gray-400 hover:text-blue-600 hover:bg-white rounded-lg transition-all border border-transparent hover:border-gray-100 shadow-sm"><RefreshCw class="w-4 h-4" /></button>
                      <button @click="deleteTicker(stock.ticker)" class="p-2 text-gray-400 hover:text-red-600 hover:bg-white rounded-lg transition-all border border-transparent hover:border-gray-100 shadow-sm"><Trash2 class="w-4 h-4" /></button>
                    </div>
                  </td>
                      </tr>
                      
                      <!-- Minimized Note Row -->
                      <tr v-if="stock.note" class="bg-yellow-50/20 border-b border-gray-50 cursor-pointer hover:bg-yellow-50/40 transition-colors" @click="toggleExpand(stock.ticker)">
                        <td colspan="8" class="px-3 py-1">
                          <div class="flex items-center gap-2 pl-10 text-xs text-gray-600 italic">
                            <FileText class="w-3.5 h-3.5 text-yellow-500 flex-shrink-0" />
                            <span class="truncate max-w-3xl">{{ stock.note }}</span>
                          </div>
                        </td>
                      </tr>
                      
                      <!-- Full History Expanded View -->
                <tr v-if="expandedTickers.has(stock.ticker)">
                  <td colspan="8" class="p-0">
                    <div class="bg-gray-50/50 border-y border-gray-100">
                      
                      <!-- Investment Notes Section -->
                      <div v-if="visibleNotePanels.has(stock.ticker)" class="p-6 border-b border-gray-100 bg-yellow-50/30">
                        <div class="flex items-center gap-2 mb-3">
                          <FileText class="w-4 h-4 text-yellow-600" />
                          <h4 class="text-xs font-black text-yellow-700 uppercase tracking-widest">Investment Thesis & Notes</h4>
                        </div>
                        <div class="relative">
                          <textarea 
                            v-model="stockNotes[stock.ticker]"
                            placeholder="Write your investment thesis, key risks, or important reminders here..."
                            class="w-full p-4 rounded-xl border border-yellow-200 bg-white focus:ring-2 focus:ring-yellow-400 focus:border-yellow-400 outline-none text-sm text-gray-700 min-h-[100px] shadow-sm resize-y"
                          ></textarea>
                          <button 
                            @click="saveNote(stock.ticker)" 
                            class="absolute bottom-3 right-3 flex items-center gap-1.5 px-3 py-1.5 bg-yellow-100 text-yellow-800 text-xs font-bold rounded-lg hover:bg-yellow-200 transition-colors border border-yellow-200"
                          >
                            <Save class="w-3.5 h-3.5" />
                            Save Note
                          </button>
                        </div>
                      </div>

                      <div class="p-6">
                        <div class="flex items-center gap-2 mb-4">
                          <History class="w-4 h-4 text-gray-400" />
                          <h4 class="text-xs font-black text-gray-500 uppercase tracking-widest">Full History Records</h4>
                        </div>
                              <div class="grid grid-cols-1 gap-2">
                                <div v-for="entry in historyData[stock.ticker]" :key="entry.id" class="relative z-10 bg-white rounded-xl border border-gray-100 shadow-sm hover:border-blue-200 transition-all hover:z-20">
                                  <div class="p-4 flex flex-wrap gap-y-4 items-center justify-between">
                                   <div class="flex items-center gap-4">
                                     <div class="w-full md:w-auto">
                                       <span class="text-[10px] font-black text-gray-400 block uppercase mb-1">{{ new Date(entry.updatedAt).toLocaleString() }}</span>
                                       <span class="text-sm font-black text-blue-600">Score: {{ entry.peterLynchScore }}</span>
                                     </div>
                                     <button @click="toggleRawHistory(entry.id)" class="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all" title="Toggle Raw Data">
                                       <History v-if="!expandedRawHistory.has(entry.id)" class="w-4 h-4" />
                                       <X v-else class="w-4 h-4" />
                                     </button>
                                   </div>
                                   <div class="flex flex-wrap gap-4 text-[10px] font-bold text-gray-600">
                                     <div class="flex flex-col">
                                       <span class="flex items-center gap-1">D/E <InfoTooltip :content="tooltips.debtToEquity" /></span>
                                       <span :class="getColorByValue(entry.debtToEquity, [0, 50], [50, 75], [75, 10000])" class="rounded px-1 border mt-0.5">{{ entry.debtToEquity }}%</span>
                                     </div>
                                     <div class="flex flex-col">
                                       <span class="flex items-center gap-1">Int.Cov <InfoTooltip :content="tooltips.interestCoverage" /></span>
                                       <span :class="getColorByValue(entry.interestCoverage, [8, 5000], [2, 8], [-5, 2])" class="rounded px-1 border mt-0.5">{{ entry.interestCoverage }}</span>
                                     </div>
                                     <div class="flex flex-col">
                                       <span class="flex items-center gap-1">D/EBITDA <InfoTooltip :content="tooltips.debtToEbitda" /></span>
                                       <span :class="getColorByValue(entry.debtToEbitda, [0, 2], [2, 4], [4, 500])" class="rounded px-1 border mt-0.5">{{ entry.debtToEbitda }}</span>
                                     </div>
                                     <div class="flex flex-col">
                                       <span class="flex items-center gap-1">P/FCF <InfoTooltip :content="tooltips.priceToFcf" /></span>
                                       <span :class="getColorByValue(entry.priceToFcf, [0, 10], [10, 20], [20, 500], [-100, -0.99])" class="rounded px-1 border mt-0.5">{{ entry.priceToFcf }}</span>
                                     </div>
                                     <div class="flex flex-col">
                                       <span class="flex items-center gap-1">ROIC <InfoTooltip :content="tooltips.roic" /></span>
                                       <span :class="getColorByValue(entry.roic, [15, 500], [5, 15], [-500, 5])" class="rounded px-1 border mt-0.5">{{ entry.roic }}%</span>
                                     </div>
                                     <div class="flex flex-col">
                                       <span class="flex items-center gap-1">ROE <InfoTooltip :content="tooltips.roe" /></span>
                                       <span :class="getColorByValue(entry.roe, [10, 1000], [3, 10], [-50, 3])" class="rounded px-1 border mt-0.5">{{ entry.roe }}%</span>
                                     </div>
                                     <div class="flex flex-col">
                                       <span class="flex items-center gap-1">ROA <InfoTooltip :content="tooltips.roa" /></span>
                                       <span :class="getColorByValue(entry.roa, [7, 1000], [3, 7], [-50, 3])" class="rounded px-1 border mt-0.5">{{ entry.roa }}%</span>
                                     </div>
                                     <div class="flex flex-col">
                                       <span class="flex items-center gap-1">Margin <InfoTooltip :content="tooltips.profitMargin" /></span>
                                       <span :class="getColorByValue(entry.profitMargin, [10, 500], [3, 10], [-50, 3])" class="rounded px-1 border mt-0.5">{{ entry.profitMargin }}%</span>
                                     </div>
                                     <div class="flex flex-col">
                                       <span class="flex items-center gap-1">PEG <InfoTooltip :content="tooltips.peg" /></span>
                                       <span :class="getColorByValue(entry.peg, [-5, 1], [1, 1.5], [1.5, 500])" class="rounded px-1 border mt-0.5">{{ entry.peg }}</span>
                                     </div>
                                     <div class="flex flex-col">
                                       <span class="flex items-center gap-1">P/B <InfoTooltip :content="tooltips.pb" /></span>
                                       <span :class="getColorByValue(entry.pb, [-5, 1], [1, 2], [2, 500])" class="rounded px-1 border mt-0.5">{{ entry.pb }}</span>
                                     </div>
                                     <div class="flex flex-col">
                                       <span class="flex items-center gap-1">EV/EBITDA <InfoTooltip :content="tooltips.evToEbitda" /></span>
                                       <span :class="getColorByValue(entry.evToEbitda, [0, 5], [5, 10], [10, 30])" class="rounded px-1 border mt-0.5">{{ entry.evToEbitda }}</span>
                                     </div>
                                     <div class="flex flex-col">
                                       <span class="flex items-center gap-1">PE (F) <InfoTooltip :content="tooltips.forwardPE" /></span>
                                       <span class="rounded px-1 border mt-0.5">{{ entry.forwardPE }}</span>
                                     </div>
                                     <div class="flex flex-col"><span>Growth</span><span class="rounded px-1 border mt-0.5">{{ entry.growthEstimate }}%</span></div>
                                     <div class="flex flex-col"><span>Div.Y</span><span class="rounded px-1 border mt-0.5">{{ entry.dividendYield }}%</span></div>
                                   </div>
                                 </div>

                                  <!-- Raw History Data (Expandable) -->
                                  <div v-if="expandedRawHistory.has(entry.id)" class="p-6 bg-gray-900 text-gray-300 border-t border-gray-800 rounded-b-xl">
                                    <div class="space-y-6">
                                     <div v-for="(data, section) in entry.rawMetrics" :key="section">
                                       <h4 class="text-white font-bold text-[9px] mb-2 uppercase bg-gray-800 px-1.5 py-0.5 rounded inline-block">{{ section }}</h4>
                                       <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-0.5">
                                         <template v-for="(val, key) in data" :key="key">
                                           <div v-if="val !== null && typeof val !== 'object'" class="flex justify-between text-[9px] border-b border-gray-800/50 pb-0.5">
                                             <span class="text-gray-500">{{ key }}:</span>
                                             <span class="font-mono text-blue-300">{{ val }}</span>
                                           </div>
                                           <div v-else-if="val && typeof val === 'object' && val.raw !== undefined" class="flex justify-between text-[9px] border-b border-gray-800/50 pb-0.5">
                                             <span class="text-gray-500">{{ key }}:</span>
                                             <span class="font-mono text-green-400">{{ val.raw }}</span>
                                           </div>
                                         </template>
                                       </div>
                                     </div>
                                   </div>
                                 </div>
                               </div>
                              </div>
                            </div>
                    </div>
                  </td>
                </tr>
              </template>
              <tr v-if="savedStocks.length === 0"><td colspan="8" class="px-3 py-12 text-center text-gray-400 italic font-medium">No stocks in your portfolio. Use the analyzer above to add.</td></tr>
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
