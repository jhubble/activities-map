import { escapeHtml } from '../utils/html.js';
import config from '../config.js';
import type { StravaActivity, ActivityFilterCounts } from '../types/index.js';

export function renderUnifiedForm({
  htmlOptions,
  authUrl,
  token = '',
  athleteid = '',
  refresh = false,
  authError = ''
}: {
  htmlOptions: string;
  authUrl: string;
  token?: string;
  athleteid?: number | string;
  refresh?: boolean;
  authError?: string;
}): string {
  const hasToken = Boolean(token);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Activities Map - Strava Route Visualizer</title>
  <link rel="stylesheet" href="/assets/basic.css">
</head>
<body>
  <div class="container">
    <header class="app-header">
      <h1 class="app-title">
        <span>🗺️</span> Activities Map
      </h1>
      <p class="app-subtitle">Generate interactive maps, spatial hulls, and detailed statistics from your Strava workouts</p>
    </header>

    <!-- Navigation / Quick status -->
    <nav class="quick-nav">
      <a class="quick-nav-link primary" id="refresh" onclick="saveFormData()" href="${escapeHtml(authUrl)}">
        <span>⚡</span> ${hasToken ? 'Re-authenticate with Strava' : 'Connect with Strava'}
      </a>
    </nav>

    ${authError ? `
      <div class="alert alert-error" role="alert">
        <strong>Strava connection failed:</strong> ${escapeHtml(authError)}
      </div>
    ` : ''}

    ${!hasToken ? `
      <div class="alert alert-info">
        <strong>Not authenticated yet?</strong> You can click <strong>Connect with Strava</strong> above to fetch new activities, or continue below to generate maps from previously cached data.
      </div>
    ` : `
      <div class="alert alert-info">
        <strong>Connected:</strong> Token is loaded. You can tweak the filters below and generate your map or view workout metrics.
      </div>
    `}

    <div class="card">
      <form id="myForm" action="/process" method="get">
        
        <h2 class="form-section-title">
          <span>⚙️</span> Authentication &amp; Athlete Details
        </h2>
        <div class="form-grid">
          <div class="form-group">
            <label for="athleteid">Strava Athlete ID</label>
            <input type="text" id="athleteid" class="form-control" name="athleteid" value="${escapeHtml(athleteid)}" placeholder="e.g. 12345678">
            <span class="note">Automatically filled after OAuth</span>
          </div>
          <div class="form-group">
            <label for="token">Strava API Token</label>
            <input type="text" id="token" class="form-control" name="token" value="${escapeHtml(token)}" placeholder="Bearer access token">
            <span class="note">Cached access token from Strava login</span>
          </div>
        </div>

        <h2 class="form-section-title">
          <span>🔍</span> Filtering &amp; Generation Options
        </h2>

        <button type="button" class="btn btn-secondary" onclick="setCurrentYearDefaults()">
          Set Current Year Defaults
        </button>
        <button type="button" class="btn btn-secondary" onclick="setNearSeattle()">
          Near Seattle
        </button>
        <button type="button" class="btn btn-secondary" onclick="setNearMe()">
          Near me
        </button>
        <span id="locationStatus" role="status" aria-live="polite"></span>
        
        <div class="form-grid">
          ${htmlOptions}
        </div>

        <div class="actions-bar">
          <button type="submit" formaction="/process" class="btn btn-primary">
            <span>🗺️</span> Generate Map
          </button>
          <button type="submit" formaction="/stats" class="btn btn-secondary">
            <span>📈</span> Show Detailed Stats
          </button>
        </div>
      </form>
    </div>

    <div class="alert alert-warning">
      <strong>Pro Tip:</strong> When running with <em>Check For Newer</em> for the first time, all activity stream tracks are downloaded and cached. Subsequent requests use the local cache for lightning-fast map generation.
    </div>
  </div>

  <script src="/formClient.js"></script>
  <script>initializeFormState()</script>
  <script>
    if (location.pathname === '/code' || location.pathname === '/coderefresh') {
      history.replaceState(null, '', '/');
    }
  </script>
</body>
</html>`;
}

export function renderMapHtml({
  kml = '',
  lat = config.default_latitude,
  long = config.default_longitude,
  tiles = 'osm',
  geoJson = '',
  trackCount,
  hullCount,
  hullSummaries,
  rateLimitReached = false,
  rateLimitWaitMinutes = 15,
  remainingCalls = 0,
  rateLimitMessage = '',
  statsUrl = '/stats'
}: {
  kml?: string;
  lat?: string | number;
  long?: string | number;
  tiles?: string;
  geoJson?: string | null;
  trackCount?: number;
  hullCount?: number;
  hullSummaries?: Array<{ id: string; areaSqMi: number; trackCount: number; distanceMi: number; relationship: string; containedWithin: string[]; intersectsWith: string[] }>;
  rateLimitReached?: boolean;
  rateLimitWaitMinutes?: number;
  remainingCalls?: number;
  rateLimitMessage?: string;
  statsUrl?: string;
}): string {
  const safeKml = encodeURIComponent(kml);
  const safeGeoJson = geoJson ? encodeURIComponent(geoJson) : '';
  const serializedLayers = JSON.stringify([safeKml, safeGeoJson])
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
  const rateLimitNotice = rateLimitReached
    ? `<div class="alert alert-warning" style="margin: 16px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
        <div>
          <strong>Notice:</strong> Strava API rate limit reached. ${escapeHtml(rateLimitMessage || `${remainingCalls} call(s) still needed.`)} Downloaded tracks were cached. Wait ~${rateLimitWaitMinutes} minute(s) before retrying to continue downloading additional tracks.
        </div>
        <button type="button" class="btn btn-secondary" onclick="window.location.reload()">Retry</button>
       </div>`
    : '';

  const osmTiles = `
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
  `;

  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Track Map - Activities Map</title>
    <link rel="stylesheet" href="/assets/basic.css">
    <link rel="stylesheet" type="text/css" href="/leaflet/leaflet.css" />
    <script src="/leaflet/leaflet.js"></script>
    <style>
      #map-container {
        padding: 16px;
        max-width: 1400px;
        margin: 0 auto;
      }
      .map-stage { position: relative; }
      .map-overlay {
        position: absolute;
        z-index: 1000;
        top: 12px;
        left: 12px;
        width: max-content;
        max-width: calc(100% - 24px);
        max-height: min(65vh, 560px);
        overflow: auto;
        margin: 0;
        padding: 10px 12px;
        background: var(--card-bg);
        box-shadow: var(--shadow-lg);
      }
      .map-overlay > summary { cursor: move !important; touch-action: none; user-select: none; }
      #map {
        height: 82vh;
        width: 100%;
        border-radius: var(--radius);
        box-shadow: var(--shadow-lg);
        border: 1px solid var(--border);
      }
      #map .leaflet-top.leaflet-left { left: 30px; }
      .nav-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 14px;
      }
      .hull-list-item {
        border: 0;
        padding: 0;
        background: transparent;
        color: var(--link, #1769aa);
        font: inherit;
        font-weight: 600;
        cursor: pointer;
      }
      .hull-list-item:hover,
      .hull-relation-link:hover { text-decoration: underline; }
      .hull-relation-links { display: flex; flex-wrap: wrap; gap: 3px; }
      .hull-relation-link {
        border: 1px solid var(--border);
        border-radius: 4px;
        padding: 1px 5px;
        background: var(--surface, #fff);
        color: var(--text-main);
        font: inherit;
        font-size: 0.8rem;
        cursor: pointer;
      }
      .hull-table-wrap {
        overflow-x: auto;
        margin-top: 6px;
      }
      .hull-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.85rem;
      }
      .hull-table th,
      .hull-table td {
        padding: 4px 8px;
        text-align: left;
        vertical-align: top;
      }
      .hull-table th {
        white-space: nowrap;
      }
      .hull-sort-button {
        border: 0;
        padding: 0;
        background: transparent;
        color: inherit;
        font: inherit;
        font-weight: 600;
        cursor: pointer;
      }
      .hull-sort-button:hover { text-decoration: underline; }
    </style>
</head>
<body>
    <div id="map-container">
      <div class="nav-bar">
        <a href="/" class="btn btn-secondary">← Back to Options</a>
        <a href="${escapeHtml(statsUrl)}" class="btn btn-secondary">View Stats</a>
      </div>
      ${rateLimitNotice}
      <div class="map-stage">
      ${hullSummaries ? `<details class="card map-overlay">
        <summary style="cursor: pointer; font-weight: 600;">Tracks included: ${trackCount ?? 0} · Hulls identified (${hullCount ?? hullSummaries.length})</summary>
        ${hullSummaries.length ? `<div class="hull-table-wrap"><table class="hull-table">
          <thead><tr><th aria-sort="none"><button type="button" class="hull-sort-button" data-sort-key="0" data-sort-type="number">Hull</button></th><th aria-sort="none"><button type="button" class="hull-sort-button" data-sort-key="1" data-sort-type="number">sq mi</button></th><th aria-sort="none"><button type="button" class="hull-sort-button" data-sort-key="2" data-sort-type="number">Tracks</button></th><th aria-sort="none"><button type="button" class="hull-sort-button" data-sort-key="3" data-sort-type="number">mi</button></th><th aria-sort="none"><button type="button" class="hull-sort-button" data-sort-key="4" data-sort-type="text">Links</button></th></tr></thead>
          <tbody>${hullSummaries.map(hull => {
            const tooltip = (target: typeof hull) => `Area ${target.areaSqMi.toFixed(2)} sq mi · ${target.trackCount} tracks · ${target.distanceMi.toFixed(2)} mi`;
            const relationLink = (id: string, symbol: string, relation: string) => {
              const target = hullSummaries.find(candidate => candidate.id === id);
              const detail = target ? tooltip(target) : 'Hull details unavailable';
              return `<button type="button" class="hull-relation-link" data-hull-id="${escapeHtml(id)}" aria-label="${escapeHtml(`${relation} hull ${id}: ${detail}`)}" title="${escapeHtml(`${relation} · ${detail}`)}">${symbol}${escapeHtml(id)}</button>`;
            };
            const relationLinks = [
              ...hull.containedWithin.map(id => relationLink(id.replace(/^Area Component /, ''), '⊂', 'Contained in')),
              ...hull.intersectsWith.map(id => relationLink(id.replace(/^Area Component /, ''), '∩', 'Intersects with'))
            ];
            const relationships = [...hull.containedWithin, ...hull.intersectsWith].join(' ');
            return `<tr><td data-sort-value="${Number(hull.id) || 0}"><button type="button" class="hull-list-item" data-hull-id="${escapeHtml(hull.id)}" title="${escapeHtml(tooltip(hull))}" aria-label="Hull ${escapeHtml(hull.id)}: ${escapeHtml(tooltip(hull))}">${escapeHtml(hull.id)}</button></td><td data-sort-value="${hull.areaSqMi}">${hull.areaSqMi.toFixed(2)}</td><td data-sort-value="${hull.trackCount}">${hull.trackCount}</td><td data-sort-value="${hull.distanceMi}">${hull.distanceMi.toFixed(2)}</td><td data-sort-value="${escapeHtml(relationships)}"><div class="hull-relation-links">${relationLinks.join('') || '<span aria-label="No relationships">—</span>'}</div></td></tr>`;
          }).join('')}</tbody>
        </table></div>` : '<p style="margin-bottom: 0; font-size: 0.85rem;">No hulls identified.</p>'}
      </details>` : ''}
      <div id="map"></div>
      </div>
    </div>
    <script>
      const layers = ${serializedLayers};
      var map = L.map('map').setView([${Number(lat)}, ${Number(long)}], 13);
      ${tiles === 'osm' ? osmTiles : ''}

      const hullLayersById = new Map();
      let hullGeoJsonLayer = null;
      let pendingHullId = null;
      let selectedHullLayer = null;
      function highlightListedHull(id) {
        const layer = hullLayersById.get(String(id));
        if (!layer || !hullGeoJsonLayer) {
          pendingHullId = String(id);
          return;
        }
        if (selectedHullLayer) hullGeoJsonLayer.resetStyle(selectedHullLayer);
        layer.setStyle({ color: '#ff0000', weight: 5, fillOpacity: 0.7 });
        layer.bringToFront();
        selectedHullLayer = layer;
        map.fitBounds(layer.getBounds(), { padding: [30, 30] });
      }
      document.querySelectorAll('[data-hull-id]').forEach(button => {
        button.addEventListener('click', () => highlightListedHull(button.dataset.hullId));
      });
      document.querySelectorAll('.hull-sort-button').forEach(button => {
        button.addEventListener('click', () => {
          const table = button.closest('table');
          const body = table?.querySelector('tbody');
          if (!table || !body) return;
          const key = button.dataset.sortKey;
          const direction = table.dataset.sortedBy === key && table.dataset.sortDirection === 'ascending' ? 'descending' : 'ascending';
          const multiplier = direction === 'ascending' ? 1 : -1;
          const rows = Array.from(body.querySelectorAll('tr'));
          rows.sort((left, right) => {
            const leftValue = left.children[Number(key)]?.dataset.sortValue || '';
            const rightValue = right.children[Number(key)]?.dataset.sortValue || '';
            if (button.dataset.sortType === 'number') return (Number(leftValue) - Number(rightValue)) * multiplier;
            return leftValue.localeCompare(rightValue, undefined, { numeric: true, sensitivity: 'base' }) * multiplier;
          });
          rows.forEach(row => body.appendChild(row));
          table.dataset.sortedBy = key;
          table.dataset.sortDirection = direction;
          table.querySelectorAll('th').forEach(header => { header.setAttribute('aria-sort', 'none'); });
          button.closest('th')?.setAttribute('aria-sort', direction);
        });
      });

      const movablePanel = document.querySelector('.map-overlay');
      const panelHandle = movablePanel?.querySelector('summary');
      if (movablePanel && panelHandle) {
        let dragStart = null;
        let dragged = false;
        panelHandle.addEventListener('pointerdown', event => {
          if (event.button !== 0) return;
          dragStart = { x: event.clientX, y: event.clientY, left: movablePanel.offsetLeft, top: movablePanel.offsetTop };
          dragged = false;
          panelHandle.setPointerCapture(event.pointerId);
        });
        panelHandle.addEventListener('pointermove', event => {
          if (!dragStart) return;
          const dx = event.clientX - dragStart.x;
          const dy = event.clientY - dragStart.y;
          if (!dragged && Math.hypot(dx, dy) < 4) return;
          dragged = true;
          event.preventDefault();
          const stage = movablePanel.parentElement;
          movablePanel.style.right = 'auto';
          movablePanel.style.left = Math.max(0, Math.min(stage.clientWidth - movablePanel.offsetWidth, dragStart.left + dx)) + 'px';
          movablePanel.style.top = Math.max(0, Math.min(stage.clientHeight - 36, dragStart.top + dy)) + 'px';
        });
        const finishPanelDrag = () => {
          if (dragged) {
            panelHandle.addEventListener('click', event => {
              event.preventDefault();
              event.stopPropagation();
            }, { capture: true, once: true });
          }
          dragStart = null;
        };
        panelHandle.addEventListener('pointerup', finishPanelDrag);
        panelHandle.addEventListener('pointercancel', finishPanelDrag);
      }

      const colors = ['red', 'green', 'yellow'];
      let color = 0;
      layers.forEach(layerFile => {
        if (layerFile && layerFile !== 'null') {
          const colorToUse = colors[color] || 'blue';
          const layerLabel = layerFile.indexOf('hull_') === 0 ? 'hull data' : 'track data';
          color++;
          fetch('/geojson/' + layerFile).then(function (response) {
            return response.json();
          }).then(geojsonJSON => {
            var defaultStyle = { color: colorToUse, weight: 2, fillOpacity: 0.2 };
            var highlightStyle = { color: "#ffe600", weight: 8, opacity: 1, fillColor: "#ff4d00", fillOpacity: 0.75, dashArray: "10 6" };
            let highlightedLayer = null;

            function highlightFeature(e) {
              const target = e.target;
              if (highlightedLayer === target) {
                geoJsonLayer.resetStyle(target);
                target.bringToBack();
                highlightedLayer = null;
              } else {
                if (highlightedLayer) {
                  geoJsonLayer.resetStyle(highlightedLayer);
                }
                target.setStyle(highlightStyle);
                target.bringToFront();
                highlightedLayer = target;
              }
            }

            const geoJsonLayer = L.geoJson(geojsonJSON, {
              style: function (feature) {
                return {
                  color: feature.properties.color,
                  fillColor: feature.properties.fillColor,
                  fillOpacity: feature.properties['fill-opacity'],
                  weight: feature.properties.weight,
                  dashArray: feature.properties.dashArray
                };
              },
              onEachFeature: function (feature, layer) {
                if (layerLabel === 'hull data' && feature.properties?.id !== undefined) {
                  hullLayersById.set(String(feature.properties.id), layer);
                }
                if (feature.properties && feature.properties.name) {
                  const activityId = feature.properties.activity_id;
                  const popupContent = activityId !== undefined && activityId !== null
                    ? '<a href="https://www.strava.com/activities/' + encodeURIComponent(String(activityId)) + '" target="_blank" rel="noopener noreferrer">' + String(feature.properties.name).replace(/[&<>\"']/g, function (character) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]; }) + '</a>'
                    : String(feature.properties.name);
                  layer.bindPopup(popupContent);
                }
                layer.setStyle(defaultStyle);
                layer.on({ click: highlightFeature });
              }
            }).addTo(map);
            if (layerLabel === 'hull data') {
              hullGeoJsonLayer = geoJsonLayer;
              if (pendingHullId !== null) highlightListedHull(pendingHullId);
            }
          }).catch(function (error) {
            console.error("Error loading geojson layer:", error);
          });
        }
      });
    </script>
</body>
</html>`;
}

interface StatsTemplateData {
  activities: StravaActivity[];
  activityProcessCounts: ActivityFilterCounts;
  elapsed: number;
  moving: number;
  earliest: number | null;
  latest: number | null;
  tracksHtml: string;
  badGPS: string[];
  badGear: StravaActivity[];
  types: Record<string, number>;
  buckets: Record<string, any>;
  dayBuckets: Record<string, any>;
  rateLimitReached?: boolean;
  rateLimitWaitMinutes?: number;
  remainingCalls?: number;
  rateLimitMessage?: string;
}

export function renderStatsHtml(data: StatsTemplateData, getDaysInMonth: (m: string) => number, metersToMiles: (m: number) => number): string {
  const { activities, activityProcessCounts, elapsed, moving, earliest, latest, tracksHtml, badGPS, badGear, types, buckets, dayBuckets, rateLimitReached, rateLimitWaitMinutes = 15, remainingCalls = 0, rateLimitMessage = '' } = data;
  const days = earliest && latest ? (latest - earliest) / 1000 / 60 / 60 / 24 : 1;
  const hours = elapsed / 60 / 60;
  const moving_hours = moving / 60 / 60;

  const rateLimitNotice = rateLimitReached
    ? `<div class="alert alert-warning" style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
        <div>
          <strong>Notice:</strong> Strava API rate limit reached. ${escapeHtml(rateLimitMessage || `${remainingCalls} call(s) still needed.`)} Wait ~${rateLimitWaitMinutes} minute(s) before retrying to continue fetching activities.
        </div>
        <button type="button" class="btn btn-secondary" onclick="window.location.reload()">Retry</button>
       </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Strava Workout Stats - Activities Map</title>
  <link rel="stylesheet" href="/assets/basic.css">
</head>
<body>
  <div class="container" style="max-width: 1100px;">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
      <h1 class="app-title" style="margin: 0;">📊 Workout Statistics</h1>
      <a href="/" class="btn btn-secondary">← Back to Options</a>
    </div>

    ${rateLimitNotice}

    <div class="card">
      <h2 class="form-section-title"><span>📈</span> Overall Summary</h2>
      <table class="styled-table">
        <thead><tr><th>Metric</th><th>Value</th></tr></thead>
        <tbody>
          <tr><td>Total Time</td><td><strong>${hours.toFixed(2)}</strong> hours</td></tr>
          <tr><td>Total Activities</td><td><strong>${activities.length}</strong></td></tr>
          <tr><td>First Recorded</td><td>${earliest ? new Date(earliest).toLocaleDateString() : 'N/A'}</td></tr>
          <tr><td>Latest Recorded</td><td>${latest ? new Date(latest).toLocaleDateString() : 'N/A'}</td></tr>
          <tr><td>Total Days Span</td><td>${days.toFixed(1)} days</td></tr>
          <tr><td>Average Hours / Day</td><td>${(hours / days).toFixed(2)} hrs/day</td></tr>
          <tr><td>Moving Hours / Day</td><td>${(moving_hours / days).toFixed(2)} hrs/day</td></tr>
          <tr><td>Total Moving Hours</td><td>${moving_hours.toFixed(2)} hrs</td></tr>
          <tr><td>Activities / Day</td><td>${(activities.length / days).toFixed(2)}</td></tr>
          <tr><td>Hours / Activity</td><td>${activities.length ? (hours / activities.length).toFixed(2) : '0'} hrs</td></tr>
          <tr><td>Yearly Projection</td><td>${((hours / days) * 365).toFixed(1)} hrs/yr</td></tr>
          <tr><td>Yearly Moving Projection</td><td>${((moving_hours / days) * 365).toFixed(1)} hrs/yr</td></tr>
        </tbody>
      </table>
    </div>

    <div class="card">
      <h2 class="form-section-title"><span>👟</span> Activity Types</h2>
      <table class="styled-table">
        <thead><tr><th>Sport Type</th><th>Total Activities</th></tr></thead>
        <tbody>
          ${Object.keys(types).sort((a, b) => types[a] - types[b]).map(t => `<tr><td>${escapeHtml(t)}</td><td><strong>${types[t]}</strong></td></tr>`).join('\n')}
        </tbody>
      </table>
    </div>

    <div class="card">
      <h2 class="form-section-title"><span>🎯</span> Activity Filter Counts</h2>
      <table class="styled-table">
        <thead><tr><th>Filter Stage</th><th>Activities Retained</th></tr></thead>
        <tbody>
          ${Object.keys(activityProcessCounts).map(k => `<tr><td>${escapeHtml(k)}</td><td>${activityProcessCounts[k]}</td></tr>`).join('\n')}
        </tbody>
      </table>
    </div>

    <div class="card">
      <h2 class="form-section-title"><span>📅</span> Monthly Breakdown</h2>
      <table class="styled-table">
        <thead><tr><th>Month</th><th>Total Elapsed (hrs)</th><th>Daily Avg (hrs)</th><th>Distance (mi)</th><th>Climb (ft)</th></tr></thead>
        <tbody>
          ${Object.keys(buckets).sort((a, b) => new Date(a).getTime() - new Date(b).getTime()).map(b => {
            const item = buckets[b];
            return `<tr>
              <td><strong>${escapeHtml(b)}</strong></td>
              <td>${(item.elapsed / 3600).toFixed(2)}</td>
              <td>${((item.elapsed / 3600) / getDaysInMonth(b)).toFixed(2)}</td>
              <td>${metersToMiles(item.distance).toFixed(2)}</td>
              <td>${(item.climb * 3.28084).toFixed(0)}</td>
            </tr>`;
          }).join('\n')}
        </tbody>
      </table>
    </div>

    <div class="card">
      <h2 class="form-section-title"><span>📆</span> Daily History</h2>
      <table class="styled-table">
        <thead><tr><th>Date</th><th>Daily Elapsed</th><th>YTD Elapsed</th><th>Daily Moving</th><th>YTD Moving</th><th>Non-moving</th><th>Distance (mi)</th><th>Climb (ft)</th></tr></thead>
        <tbody>
          ${(() => {
            let year = 0;
            let yearCount = 0;
            let yearCountMoving = 0;
            return Object.keys(dayBuckets).sort((a, b) => new Date(a).getTime() - new Date(b).getTime()).map(bucket => {
              const currentYear = new Date(bucket).getFullYear();
              if (year !== currentYear) {
                year = currentYear;
                yearCount = 0;
                yearCountMoving = 0;
              }
              yearCount += dayBuckets[bucket].elapsed;
              yearCountMoving += dayBuckets[bucket].moving;
              return `<tr>
                <td>${escapeHtml(bucket)}</td>
                <td>${(dayBuckets[bucket].elapsed / 3600).toFixed(2)}</td>
                <td>${(yearCount / 3600).toFixed(2)}</td>
                <td>${(dayBuckets[bucket].moving / 3600).toFixed(2)}</td>
                <td>${(yearCountMoving / 3600).toFixed(2)}</td>
                <td>${((dayBuckets[bucket].elapsed - dayBuckets[bucket].moving) / 3600).toFixed(2)}</td>
                <td>${metersToMiles(dayBuckets[bucket].distance).toFixed(2)}</td>
                <td>${(dayBuckets[bucket].climb * 3.28084).toFixed(0)}</td>
              </tr>`;
            }).join('\n');
          })()}
        </tbody>
      </table>
    </div>

    <div class="card">
      <h2 class="form-section-title"><span>🏃</span> All Track Records</h2>
      ${tracksHtml}
    </div>

    ${badGear.length ? `
      <div class="card">
        <h2 class="form-section-title"><span>⚠️</span> Tracks With Missing Gear (${badGear.length})</h2>
        ${badGear.map(t => `<a target="_blank" href="https://www.strava.com/activities/${t.id}">${escapeHtml(t.name)}</a><br />`).join('\n')}
      </div>
    ` : ''}

    ${badGPS.length ? `
      <div class="card">
        <h2 class="form-section-title"><span>⚠️</span> Tracks With Missing GPS (${badGPS.length})</h2>
        ${badGPS.join('<br />\n')}
      </div>
    ` : ''}

  </div>
</body>
</html>`;
}
