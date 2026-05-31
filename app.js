// Main dashboard app
(function(){
  // Metrics
  const elTraffic = document.getElementById('metric-traffic');
  const elWeather = document.getElementById('metric-weather');
  const elCrime = document.getElementById('metric-crime');
  const elPop = document.getElementById('metric-pop');

  // Charts
  const trafficCtx = document.getElementById('traffic-chart').getContext('2d');
  const crimeCtx = document.getElementById('crime-chart').getContext('2d');
  const populationCtx = document.getElementById('population-chart').getContext('2d');
  const analyticsCtx = document.getElementById('analytics-chart').getContext('2d');

  const trafficSeries = MockData.generateTrafficSeries(24);
  const populationSeries = generatePopulationSeries(6);
  let analyticsChart = null;

  const trafficChart = new Chart(trafficCtx, {
    type: 'line',
    data: { labels: trafficSeries.labels, datasets:[{label:'Avg speed',data:trafficSeries.data,borderColor:'#3b82f6',backgroundColor:'rgba(59,130,246,0.08)',tension:0.25}]},
    options:{plugins:{legend:{display:false}},scales:{y:{beginAtZero:true}}}
  });

  const populationChart = new Chart(populationCtx, {
    type: 'bar',
    data: {
      labels: populationSeries.labels,
      datasets: [{
        label: 'Population',
        data: populationSeries.data,
        backgroundColor: '#4f8cff',
        borderRadius: 18,
        borderSkipped: false
      }]
    },
    options: {
      plugins: {legend:{display:false}},
      scales: {
        x: {grid:{display:false},ticks:{color:'#a8b4c7'}},
        y: {beginAtZero:true,ticks:{color:'#a8b4c7',callback:value=>value>=1000000?`${(value/1000000).toFixed(1)}M`:value}}    }
    }
  });

  function groupByType(incidents){
    const map = {};
    incidents.forEach(i=>map[i.type]=(map[i.type]||0)+1);
    return Object.entries(map).map(([k,v])=>({k,v}));
  }

  function generatePopulationSeries(years=6){
    const currentYear = new Date().getFullYear();
    const labels = [];
    const data = [];
    let base = 1500000;
    for(let i=years-1;i>=0;i--){
      labels.push((currentYear - i).toString());
      data.push(Math.round(base));
      base *= 1 + (0.01 + Math.random()*0.015);
    }
    return {labels,data};
  }

  let incidents = MockData.generateIncidents(180);
  const crimeSummary = groupByType(incidents);
  let latestAreaWeather = { label: '22°C', description: 'Clear skies' };
  let latestPopulation = 1580000;

  function updateCrimeMeta(){
    const summary = groupByType(incidents).sort((a,b)=>b.v-a.v);
    const topType = summary[0] ? summary[0].k : 'None';
    const totalClusters = summary.reduce((sum,item)=>sum+item.v,0);
    const best = document.getElementById('crime-top-type');
    const clusters = document.getElementById('crime-clusters');
    if(best) best.textContent = topType;
    if(clusters) clusters.textContent = totalClusters;
  }

  const crimeChart = new Chart(crimeCtx,{
    type:'bar',
    data:{labels:crimeSummary.map(x=>x.k),datasets:[{data:crimeSummary.map(x=>x.v),backgroundColor:['#f97316','#ef4444','#f59e0b','#10b981','#8b5cf6'],borderRadius:16,borderSkipped:false}]},
    options:{plugins:{legend:{display:false}},scales:{x:{grid:{display:false},ticks:{color:'#a8b4c7'}},y:{beginAtZero:true,ticks:{color:'#a8b4c7'}}},layout:{padding:{top:10,bottom:6}}}
  });

  function getWeatherDescription(code){
    const map = {
      0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
      45: 'Fog', 48: 'Depositing rime fog', 51: 'Light drizzle', 53: 'Moderate drizzle',
      55: 'Dense drizzle', 61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
      71: 'Light snow', 73: 'Moderate snow', 75: 'Heavy snow', 80: 'Rain showers',
      95: 'Thunderstorm'
    };
    return map[code] || 'Unknown';
  }

  async function fetchWeather(lat, lng){
    try{
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current_weather=true&hourly=relativehumidity_2m,apparent_temperature,pressure_msl,uv_index&timezone=auto`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('Weather fetch failed');
      const data = await response.json();
      const current = data.current_weather;
      const timeIndex = data.hourly.time.indexOf(current.time);
      const humidity = timeIndex >= 0 && data.hourly.relativehumidity_2m ? data.hourly.relativehumidity_2m[timeIndex] : null;
      const feelsLike = timeIndex >= 0 && data.hourly.apparent_temperature ? data.hourly.apparent_temperature[timeIndex] : current.temperature;
      const pressure = timeIndex >= 0 && data.hourly.pressure_msl ? data.hourly.pressure_msl[timeIndex] : null;
      const uv = timeIndex >= 0 && data.hourly.uv_index ? data.hourly.uv_index[timeIndex] : null;
      return {
        temp: Math.round(current.temperature),
        label: `${Math.round(current.temperature)}°C`,
        description: getWeatherDescription(current.weathercode),
        feelsLike: Math.round(feelsLike),
        humidity: humidity !== null ? Math.round(humidity) : null,
        wind: current.windspeed ? `${Math.round(current.windspeed)} km/h` : '--',
        pressure: pressure !== null ? `${Math.round(pressure)} mb` : '--',
        uvIndex: uv !== null ? `${Math.round(uv)}` : '--',
      };
    } catch(err){
      return { temp: null, label: '--', description: 'Weather unavailable', feelsLike: '--', humidity: '--', wind: '--', pressure: '--', uvIndex: '--' };
    }
  }

  async function fetchTraffic(lat, lng){
    try{
      if (DashboardConfig.traffic.provider === 'tomtom' && DashboardConfig.traffic.tomtomApiKey){
        const key = DashboardConfig.traffic.tomtomApiKey;
        const url = `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point=${lat},${lng}&unit=KMPH&key=${key}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error('Traffic API error');
        const data = await response.json();
        const flow = data.flowSegmentData;
        const speed = Math.round(flow.currentSpeed);
        const freeFlow = Math.round(flow.freeFlowSpeed);
        const status = speed < freeFlow * 0.7 ? 'Heavy' : speed < freeFlow * 0.9 ? 'Moderate' : 'Free';
        return { speed, label: `${speed} km/h`, status };
      }
    } catch(err){
      console.warn('Traffic fetch failed:', err);
    }
    const fallbackSpeed = Math.max(10, Math.round(40 + Math.sin(Date.now()/600000)*20 + (Math.random()*20-8)));
    const status = fallbackSpeed < 20 ? 'Heavy' : fallbackSpeed < 35 ? 'Moderate' : 'Free';
    return { speed: fallbackSpeed, label: `${fallbackSpeed} km/h`, status, fallback: true };
  }

  async function fetchPopulation(bounds){
    try{
      if (DashboardConfig.population.provider === 'geonames' && DashboardConfig.population.geonamesUsername){
        const username = DashboardConfig.population.geonamesUsername;
        const url = `https://secure.geonames.org/searchJSON?north=${bounds.north}&south=${bounds.south}&east=${bounds.east}&west=${bounds.west}&featureClass=P&maxRows=40&username=${username}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error('Population fetch failed');
        const data = await response.json();
        const places = Array.isArray(data.geonames) ? data.geonames : [];
        const total = places.reduce((sum,place) => sum + (place.population || 0), 0);
        return total || null;
      }
    } catch(err){
      console.warn('Population fetch failed:', err);
    }
    return null;
  }

  // Flood list removed per request (kept flood presence in sidebar only)

  const map = L.map('map',{zoomControl:true}).setView([ (MockData.bbox.north+MockData.bbox.south)/2, (MockData.bbox.west+MockData.bbox.east)/2 ],13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors'}).addTo(map);

  const popPoints = MockData.generatePopulationPoints(300);
  const heat = L.heatLayer(popPoints.map(p=>[p[0],p[1],p[2]]),{radius:25,blur:20,maxZoom:17}).addTo(map);

  // Risk overlay (computed from flood sensors, rainfall, incidents, population)
  let riskHeat = null;
  let floodSensors = MockData.generateFloodSensors();
  let rainfallSeries = MockData.generateRainfallSeries(24);
  let emergencyCalls = MockData.generateEmergencyCalls(60);

  function computeAndAddRisk(){
    const riskPoints = MockData.estimateRisk(floodSensors, rainfallSeries, incidents, popPoints);
    if (riskHeat) map.removeLayer(riskHeat);
    riskHeat = L.heatLayer(riskPoints, {radius:30,blur:25,maxZoom:17,gradient:{0.0:'rgba(0,0,0,0)',0.3:'#3b82f6',0.6:'#f97316',1.0:'#ef4444'}}).addTo(map);
  }
  computeAndAddRisk();

  function renderFloodPanel(){
    const html = floodSensors.map((s,i)=>`<div style="padding:6px 0;font-size:13px"><strong>${s.loc}</strong> <span style="color:#9aa6b2">${s.level.toFixed(2)} m</span></div>`).join('');
    const div = document.createElement('div'); div.innerHTML = html; return div;
  }

  function renderRainfallPanel(){
    const recent = rainfallSeries.data.slice(-6); const avg = (recent.reduce((a,b)=>a+b,0)/recent.length).toFixed(2);
    return `<div style="font-size:13px"><strong>Recent avg:</strong> ${avg} mm/h<br/><strong>Last 6h rainfall:</strong> ${recent.join(', ')} mm</div>`;
  }

  function renderWeatherSummary(){
    const temp = document.getElementById('weather-temp');
    const cond = document.getElementById('weather-cond');
    const feels = document.getElementById('weather-feels');
    const humidity = document.getElementById('weather-humidity');
    const wind = document.getElementById('weather-wind');
    const note = document.getElementById('weather-note');
    const current = latestAreaWeather || { label:'--', description:'No data', feelsLike:'--', humidity:'--', wind:'--' };
    if(temp) temp.textContent = current.label;
    if(cond) cond.textContent = current.description;
    if(feels) feels.textContent = current.feelsLike !== undefined ? `${current.feelsLike}°C` : '--';
    if(humidity) humidity.textContent = current.humidity !== null && current.humidity !== undefined ? `${current.humidity}%` : '--';
    if(wind) wind.textContent = current.wind || '--';
    if(note) note.textContent = `Updated ${new Date().toLocaleTimeString()}`;
  }

  function renderFloodSummary(){
    const container = document.getElementById('flood-summary');
    if (!container) return;
    container.innerHTML = floodSensors.map(s=>`<div style="padding:6px 3px;font-size:13px"><strong>${s.loc}</strong>: ${s.level.toFixed(2)} m</div>`).join('');
  }

  function renderEmergencyPanel(){
    const recent = emergencyCalls.slice(0,10).map(c=>`<li><span>${c.type} (P${c.priority})</span><strong>${c.id}</strong></li>`).join('');
    const ul = document.createElement('ul'); ul.className = 'list'; ul.innerHTML = recent; return ul;
  }

  const markers = L.markerClusterGroup();
  function renderIncidentsOnMap(data){
    markers.clearLayers();
    data.forEach(pt=>{
      const m = L.marker([pt.lat,pt.lng]);
      m.bindPopup(`<strong>${pt.type}</strong><div>Severity: ${pt.severity}</div>`);
      markers.addLayer(m);
    });
    map.addLayer(markers);
  }

  renderIncidentsOnMap(incidents.slice(0,120));
  updateCrimeMeta();

  function formatPopulation(value){
    if (typeof value !== 'number') return value;
    if (value >= 1000000) return `${(value/1000000).toFixed(2)}M`;
    return value.toLocaleString();
  }

  function renderPopulationSummary(){
    const total = document.getElementById('population-total');
    const growth = document.getElementById('population-growth');
    const trend = document.getElementById('population-trend');
    if (total) total.textContent = formatPopulation(latestPopulation);
    if (growth) {
      const previous = populationSeries.data[populationSeries.data.length-2] || latestPopulation;
      const current = populationSeries.data[populationSeries.data.length-1];
      const rate = current && previous ? (((current - previous) / previous) * 100).toFixed(1) : '0.0';
      growth.textContent = `${rate}%`;
    }
    if (trend) {
      const current = populationSeries.data[populationSeries.data.length-1];
      const previous = populationSeries.data[populationSeries.data.length-2] || current;
      if (current > previous) trend.textContent = 'Growing';
      else if (current < previous) trend.textContent = 'Declining';
      else trend.textContent = 'Stable';
    }
    if (populationChart) populationChart.update();
  }

  const globalCities = [
    {name:'New York', country:'US', lat:40.71, lon:-74.01},
    {name:'London', country:'GB', lat:51.51, lon:-0.13},
    {name:'Tokyo', country:'JP', lat:35.68, lon:139.69},
    {name:'Sydney', country:'AU', lat:-33.87, lon:151.21},
    {name:'Cairo', country:'EG', lat:30.04, lon:31.24},
    {name:'Paris', country:'FR', lat:48.85, lon:2.35},
    {name:'Rio de Janeiro', country:'BR', lat:-22.91, lon:-43.17},
    {name:'Moscow', country:'RU', lat:55.75, lon:37.62},
    {name:'Delhi', country:'IN', lat:28.70, lon:77.10},
    {name:'Johannesburg', country:'ZA', lat:-26.20, lon:28.04}
  ];

  async function renderGlobalWeather(){
    const container = document.getElementById('global-weather-list');
    if (!container) return;
    container.textContent = 'Updating global weather...';
    try {
      const results = await Promise.all(globalCities.map(async city => ({
        city,
        weather: await fetchWeather(city.lat, city.lon)
      })));
      container.innerHTML = results.map(item => {
        const weather = item.weather;
        return `<div style="padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.08)"><strong>${item.city.name}, ${item.city.country}</strong><div style="font-size:13px;color:#cbd5e1;margin-top:4px;">${weather.label} · ${weather.description} · Humidity ${weather.humidity !== null ? weather.humidity + '%' : '--'} · Wind ${weather.wind}</div></div>`;
      }).join('');
    } catch(err){
      container.textContent = 'Unable to load global weather.';
    }
  }

  function updateClock(){
    const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Manila' }));
    const date = now.toLocaleDateString('en-US', { month:'long', day:'numeric', year:'numeric' });
    const day = now.toLocaleDateString('en-US', { weekday:'long' });
    const time = now.toLocaleTimeString('en-US', { hour:'2-digit', minute:'2-digit', second:'2-digit' });
    const dateEl = document.getElementById('clock-date');
    const dayEl = document.getElementById('clock-day');
    const timeEl = document.getElementById('clock-time');
    if (dateEl) dateEl.textContent = date;
    if (dayEl) dayEl.textContent = day;
    if (timeEl) timeEl.textContent = time;
  }

  function getMapArea(){
    const center = map.getCenter();
    const bounds = map.getBounds();
    return {
      center: [center.lat, center.lng],
      bounds: {
        north: bounds.getNorth(),
        south: bounds.getSouth(),
        west: bounds.getWest(),
        east: bounds.getEast()
      }
    };
  }

  async function updateAreaRealtime(){
    const area = getMapArea();
    const weather = await fetchWeather(area.center[0], area.center[1]);
    const traffic = await fetchTraffic(area.center[0], area.center[1]);
    const population = await fetchPopulation(area.bounds);

    latestAreaWeather = weather;
    latestPopulation = population || latestPopulation;
    if (typeof latestPopulation === 'number') {
      populationSeries.data[populationSeries.data.length-1] = latestPopulation;
    }

    elWeather.textContent = weather.label;
    elWeather.title = weather.description || 'Weather data';
    elTraffic.textContent = traffic.label;
    elTraffic.title = traffic.status ? `Traffic status: ${traffic.status}` : '';
    elPop.textContent = formatPopulation(latestPopulation);
    renderPopulationSummary();

    document.getElementById('weather-temp').textContent = weather.label;
    document.getElementById('weather-cond').textContent = weather.description;
    document.getElementById('weather-feels').textContent = weather.feelsLike !== undefined ? `${weather.feelsLike}°C` : '--';
    document.getElementById('weather-humidity').textContent = weather.humidity !== null ? `${weather.humidity}%` : '--';
    document.getElementById('weather-wind').textContent = weather.wind || '--';
    document.getElementById('weather-note').textContent = `Updated ${new Date().toLocaleTimeString()}`;
    renderFloodSummary();
  }

  function updateMetrics(){
    const lastSpeed = trafficSeries.data[trafficSeries.data.length-1] || 0;
    elTraffic.textContent = `${lastSpeed} km/h`;
    elWeather.textContent = latestAreaWeather.label;
    elWeather.title = latestAreaWeather.description || '';
    elCrime.textContent = incidents.length;
    elPop.textContent = formatPopulation(latestPopulation);
  }

  updateMetrics();
  renderPopulationSummary();
  updateAreaRealtime();

  // Sidebar functionality: toggle views and wire section buttons
  function showSection(section){
    const allCards = ['map-card','crime-card','traffic-card','population-card','reports-card','analytics-card','alerts-card','weather-card','flood-card','global-weather-card'];
    // dashboard shows all
    if (section === 'dashboard'){
      allCards.forEach(id=>document.getElementById(id).classList.remove('hidden'));
      return;
    }
    // hide all then show relevant
    allCards.forEach(id=>document.getElementById(id).classList.add('hidden'));
    if (section === 'traffic') document.getElementById('traffic-card').classList.remove('hidden');
    else if (section === 'crime') document.getElementById('crime-card').classList.remove('hidden');
    else if (section === 'population') document.getElementById('population-card').classList.remove('hidden');
    else if (section === 'floods') {
      document.getElementById('map-card').classList.remove('hidden');
      document.getElementById('flood-card').classList.remove('hidden');
      renderFloodSummary();
    }
    else if (section === 'weather') {
      document.getElementById('weather-card').classList.remove('hidden');
      renderWeatherSummary();
    }
    else if (section === 'alerts') {
      document.getElementById('alerts-card').classList.remove('hidden');
      renderAlerts();
    }
    else if (section === 'global-weather') {
      document.getElementById('global-weather-card').classList.remove('hidden');
      renderGlobalWeather();
    }
    else if (section === 'mapview') document.getElementById('map-card').classList.remove('hidden');
    else if (section === 'reports'){
      document.getElementById('map-card').classList.remove('hidden');
      document.getElementById('crime-card').classList.remove('hidden');
      document.getElementById('reports-card').classList.remove('hidden');
    }
    else if (section === 'analytics'){
      document.getElementById('map-card').classList.remove('hidden');
      document.getElementById('crime-card').classList.remove('hidden');
      document.getElementById('analytics-card').classList.remove('hidden');
    }
  }

  function initSidebar(){
    const buttons = document.querySelectorAll('.sidebar nav button[data-section]');
    buttons.forEach(btn=>{
      btn.addEventListener('click', ()=>{
        // update active state
        document.querySelectorAll('.sidebar nav button').forEach(b=>b.classList.remove('active'));
        btn.classList.add('active');
        const section = btn.getAttribute('data-section');
        showSection(section);
      });
    });
  }

  initSidebar();

  // Topbar controls
  document.getElementById('time-range').addEventListener('change',(e)=>{
    // currently this just updates the traffic chart label
    const hrs = Number(e.target.value);
    // regenerate traffic series with new length
    const series = MockData.generateTrafficSeries(hrs);
    trafficChart.data.labels = series.labels; trafficChart.data.datasets[0].data = series.data; trafficChart.update();
  });

  document.getElementById('toggle-pop').addEventListener('change',(e)=>{
    const visible = e.target.checked;
    if (visible) map.addLayer(heat);
    else map.removeLayer(heat);
  });
  document.getElementById('toggle-incidents').addEventListener('change',(e)=>{
    const visible = e.target.checked;
    if (visible) map.addLayer(markers);
    else map.removeLayer(markers);
  });
  document.getElementById('toggle-risk').addEventListener('change',(e)=>{
    const visible = e.target.checked;
    if (visible){ if (riskHeat) map.addLayer(riskHeat); else computeAndAddRisk(); }
    else if (riskHeat) map.removeLayer(riskHeat);
  });
  document.getElementById('toggle-traffic').addEventListener('change',(e)=>{
    // placeholder: could add traffic layer later
    const note = document.querySelector('#traffic-card .small-note');
    if (note) note.textContent = e.target.checked ? 'Traffic layer: ON' : 'Traffic layer: OFF';
  });

  // Reports, Analytics, Alerts, Settings renderers
  function formatNumber(value){
    return typeof value === 'number' ? value.toLocaleString() : value;
  }

  function generateReport(id){
    const output = document.getElementById('report-output');
    if (!output) return;
    const avgTraffic = Math.round(trafficSeries.data.reduce((sum,value)=>sum+value,0) / trafficSeries.data.length);
    const recentIncidents = incidents.filter(i=>Date.now() - i.timestamp < 1000*60*60*24);
    const summary = groupByType(incidents).sort((a,b)=>b.v-a.v);
    const floodLines = floodSensors.map(s=>`• ${s.loc}: ${s.level.toFixed(2)} m`).join('\n');
    const populationText = typeof latestPopulation === 'number' ? latestPopulation.toLocaleString() : latestPopulation;
    let html = '';

    if (id === 'r1'){
      html = `Daily Traffic Summary\n• Latest: ${trafficSeries.data[trafficSeries.data.length-1]} km/h\n• 24h avg: ${avgTraffic} km/h\n• Traffic layer: ${document.getElementById('toggle-traffic').checked ? 'ON' : 'OFF'}\n• Updated: ${new Date().toLocaleTimeString()}`;
    } else if (id === 'r2'){
      html = `Weekly Crime Report\n• Total incidents: ${incidents.length}\n• Last 24h incidents: ${recentIncidents.length}\n• Top types: ${summary.slice(0,3).map(item=>`${item.k} (${item.v})`).join(', ')}`;
    } else if (id === 'r3'){
      html = `Population Density Snapshot\n• Population: ${populationText}\n• Heatmap points: ${popPoints.length}\n• Population layer: ${document.getElementById('toggle-pop').checked ? 'Visible' : 'Hidden'}`;
    } else if (id === 'r4'){
      const rainAvg = (rainfallSeries.data.slice(-6).reduce((sum, value)=>sum+value,0) / 6).toFixed(2);
      html = `Flood Risk Overview\n${floodLines}\n• Risk layer: ${document.getElementById('toggle-risk').checked ? 'Visible' : 'Hidden'}\n• Rain avg (6h): ${rainAvg} mm/h`;
    }

    output.innerText = html;
  }

  function renderReports(){
    const container = document.getElementById('reports-list');
    const output = document.getElementById('report-output');
    container.innerHTML = '';
    if (output) output.innerText = 'Select a report to generate a live summary.';
    const reports = [
      {id:'r1',title:'Daily Traffic Summary'},
      {id:'r2',title:'Weekly Crime Report'},
      {id:'r3',title:'Population Density Snapshot'},
      {id:'r4',title:'Flood Risk Overview'}
    ];
    reports.forEach(r=>{
      const div = document.createElement('div');
      div.className = 'report-item';
      div.innerHTML = `<div class="report-content"><strong>${r.title}</strong><span>Tap to view the latest summary.</span></div><button data-id="${r.id}">View</button>`;
      div.querySelector('button').addEventListener('click',()=>generateReport(r.id));
      container.appendChild(div);
    });
  }

  function renderAnalytics(){
    const labels = ['Theft','Assault','Vandalism','Other'];
    const values = [30,20,25,25];
    if (analyticsChart) analyticsChart.destroy();
    analyticsChart = new Chart(analyticsCtx,{type:'doughnut',data:{labels, datasets:[{data:values,backgroundColor:['#f97316','#ef4444','#f59e0b','#10b981'],hoverOffset:8,borderWidth:0}]},options:{plugins:{legend:{position:'bottom',labels:{color:'#cbd5e1',boxWidth:12,boxHeight:12}},tooltip:{bodyColor:'#fff',titleColor:'#fff',backgroundColor:'rgba(15,23,42,0.95)'}},cutout:'70%',layout:{padding:12}}});
    const response = document.getElementById('analytics-response');
    const accuracy = document.getElementById('analytics-accuracy');
    const reduction = document.getElementById('analytics-reduction');
    if(response) response.textContent = '1.8s';
    if(accuracy) accuracy.textContent = '92%';
    if(reduction) reduction.textContent = '14%';
  }

  function renderAlerts(){
    const ul = document.getElementById('alerts-list'); ul.innerHTML='';
    const recent = incidents.slice(0,8);
    recent.forEach(i=>{
      const li = document.createElement('li');
      li.innerHTML = `<span>${i.type} @ ${i.lat.toFixed(3)},${i.lng.toFixed(3)}</span><strong>sev ${i.severity}</strong>`;
      ul.appendChild(li);
    });
  }

  // ensure renderers are available when showing
  function preparePanels(){ renderReports(); renderAnalytics(); renderAlerts(); renderWeatherSummary(); renderFloodSummary(); renderPopulationSummary(); renderGlobalWeather(); updateClock(); }
  preparePanels();
  setInterval(updateClock, 1000);
  setInterval(renderGlobalWeather, 60000);

  map.on('moveend',()=>{
    updateAreaRealtime();
  });

  function refreshPopulationTrend(){
    const last = populationSeries.data[populationSeries.data.length-1] || latestPopulation;
    const change = Math.round(last * (Math.random() * 0.0015 + 0.0002));
    const next = Math.max(last, last + change);
    populationSeries.data[populationSeries.data.length-1] = next;
    latestPopulation = next;
    renderPopulationSummary();
  }

  setInterval(async ()=>{
    const newTraffic = Math.max(8, Math.round(40 + Math.sin(Date.now()/600000)*20 + (Math.random()*20-8)));
    trafficSeries.data.shift(); trafficSeries.data.push(newTraffic);
    trafficChart.data.datasets[0].data = trafficSeries.data; trafficChart.update();

    const newInc = MockData.generateIncidents(1)[0];
    incidents.unshift(newInc);
    const summary = groupByType(incidents);
    crimeChart.data.labels = summary.map(x=>x.k); crimeChart.data.datasets[0].data = summary.map(x=>x.v); crimeChart.update();
    updateCrimeMeta();
    renderIncidentsOnMap(incidents.slice(0,150));

    refreshPopulationTrend();
    await updateAreaRealtime();
  },20000);

  window.addEventListener('resize', ()=>{ trafficChart.resize(); crimeChart.resize(); });

})();
