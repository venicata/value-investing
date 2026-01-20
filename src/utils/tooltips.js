export const tooltips = {
  peterLynch: `
    <strong>✅ Peter Lynch's Valuation Result</strong><br/>
    Формула: (Future growth of EPS + Dividend yield) / Future P/E ratio
  `,
  forwardPE: `
    <strong>💰 Forward P/E Ratio: Ценови анализ</strong><br/><br/>
    Без растеж или EPS growth -> 10 P/E<br/>
    5-7 % F EPS GROWTH -> 14-16 P/E<br/>
    10-15% F EPS GROWTH -> 20-23 P/E<br/><br/>
    📊 <strong>Какво е Forward P/E Ratio?</strong><br/>
    Това е цена на акцията, разделена на очакваната печалба на акция (EPS) за следващите 12 месеца.<br/><br/>
    📈 <strong>Как се интерпретира?</strong><br/>
    < 10: Много ниско – може да е подценена или риск.<br/>
    10–15: Консервативно оценена (Value компании).<br/>
    15–25: Здравословно ниво за стабилен растеж.<br/>
    > 25: Скъпа – предполага бърз растеж или балон.<br/><br/>
    ⚠️ Forward P/E > Trailing P/E -> Очакван спад на печалбите.
  `,
  debtToEquity: `
    <strong>10.🔻 Long Debt/Equity % < 50</strong><br/><br/>
    🔹 <strong>Какво представлява?</strong><br/>
    Съотношението между дългосрочните задължения и собствения капитал (Equity).<br/><br/>
    📊 <strong>Оценка:</strong><br/>
    < 0.5: Много нисък дълг.<br/>
    0.5 – 1.0: Здравословен ливъридж.<br/>
    1.0 – 2.0: Умерен риск.<br/>
    > 2.0: Висок дълг – силен риск при лихвени ръстове.
  `,
  profitMargin: `
    <strong>8.🔧 Profit Margin % ~ > 5-10</strong><br/>
    Анализ на ефективността. Показва колко процента от приходите остават като чиста печалба.
  `,
  roe: `
    <strong>9.🔧 Return on Equity % ~ 10-15</strong><br/><br/>
    <strong>ROE = Net Income / Shareholder’s Equity</strong><br/><br/>
    Показва колко печалба генерира компанията спрямо капитала на акционерите.<br/>
    > 15%: Отлично.<br/>
    10–15%: Добро, стабилно ниво.<br/>
    < 10%: Слаба ефективност.
  `,
  roa: `
    <strong>10.🔧 Return on Assets %</strong><br/><br/>
    <strong>ROA = Net Income / Total Assets</strong><br/><br/>
    Показва колко ефективно компанията използва всичките си активи.<br/>
    > 7–8%: Добър показател.<br/>
    3–7%: Приемливо.<br/>
    < 3%: Ниска ефективност.
  `,
  peg: `
    <strong>3.💰 PEG Ratio < 1</strong><br/><br/>
    PEG се използва за бизнеси с P/E над > 28-30.<br/>
    <strong>PEG = P/E / Growth</strong><br/><br/>
    PEG < 1: Подценена компания.<br/>
    PEG ≈ 1: Справедлива оценка.<br/>
    PEG > 1: Надценена спрямо растежа.
  `,
  dividendYield: `
    <strong>💰 Forward Annual Dividend Yield</strong><br/><br/>
    3–6%: Златната среда.<br/>
    > 6%: Атрактивно, но често сигнализира риск.<br/>
    < 1.5%: Нисък дивидент (растежни компании).
  `,
  pb: `
    <strong>6.⚠️ P/B Price-to-Book Ratio < 1 ~ 1.3</strong><br/><br/>
    P/B = Market Cap / Total Equity<br/><br/>
    < 1: Потенциално подценена (под счетоводна стойност).<br/>
    1–2: Разумна оценка.<br/>
    > 2: Скъпа (нормално за Tech).
  `,
  evToEbitda: `
    <strong>🏢 Enterprise Value (EV) / EBITDA ~ 1-3</strong><br/><br/>
    EV = Market Cap + Total Debt − Cash<br/>
    Показва реалната цена за придобиване на компанията спрямо нейната печалба.
  `,
  interestCoverage: `
    <strong>4.🔻 Interest Coverage Ratio > 5 - 10</strong><br/><br/>
    <strong>ICR = EBIT / Interest Expense</strong><br/><br/>
    Показва колко пъти компанията може да покрие лихвите си.<br/>
    > 8–10: Много здравословно.<br/>
    5–8: Добро покритие.<br/>
    < 2: Висок риск.
  `,
  debtToEbitda: `
    <strong>5.🔻 Debt to EBITDA < 1 ~ 2.5</strong><br/><br/>
    Показва колко години са нужни за изплащане на дълга чрез EBITDA.<br/>
    < 1: Отлично.<br/>
    1–3: Здрава структура.<br/>
    > 4: Висок риск.
  `,
  priceToFcf: `
    <strong>2.💰 Price To Free Cash Flow ~ 15-20</strong><br/><br/>
    <strong>P/FCF = Market Cap / Free Cash Flow</strong><br/><br/>
    < 10: Много евтина.<br/>
    10–15: Разумна, здрава оценка.<br/>
    > 20: Скъпо.
  `,
  roic: `
    <strong>7.🔧 ROIC %</strong><br/><br/>
    <strong>ROIC = NOPAT / Invested Capital</strong><br/><br/>
    > 15%: Отлично (Strong economic moat).<br/>
    10–15%: Добра възвращаемост.<br/>
    < 5%: Слаба ефективност.
  `
};
