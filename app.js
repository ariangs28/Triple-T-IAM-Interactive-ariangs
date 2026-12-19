// ------------------------------------------------------------------
// TRIPLE-T IAM INTERACTIVE (VERSION 3 SEPRATE FROM DICE INTERACTIVE)
// ------------------------------------------------------------------

let ttParams = makeTripleTParams();
let ttBaselineResults = null; // Fixed default baselines (Stern, Nordhaus, Triple-T, Gamma)
let ttCustomRun = null;       // Single custom Triple-T run (dotted line)

document.addEventListener("DOMContentLoaded", () => {
  initTabs();
  initSliders();
  initParamTable();

  document.getElementById("btnRunTripleT").addEventListener("click", runCustomModel);
  document.getElementById("btnResetTripleT").addEventListener("click", resetDefaults);
  document.getElementById("btnExportCSV").addEventListener("click", exportCSV);

  const statusEl = document.getElementById("ttSolveStatus");
  statusEl.textContent = "Solving fixed baselines...";
  setTimeout(() => {
    const defaultIds = ["low_rho", "high_rho", "tiered_arisa", "weitzman_gamma"];
    ttBaselineResults = runAllTripleT(makeTripleTParams(), defaultIds);
    renderSummaryAndDiagnostics();
    render8Charts();
    renderDataTable();
    statusEl.textContent = "Baselines Ready — Adjust sliders & click Run for 1 custom dotted line";
  }, 20);
});

function initTabs() {
  const btns = document.querySelectorAll(".tab-btn");
  const panels = document.querySelectorAll(".tab-panel");
  btns.forEach(btn => {
    btn.addEventListener("click", () => {
      btns.forEach(b => b.classList.remove("active"));
      panels.forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab).classList.add("active");
      if (btn.dataset.tab === "tab-sim") window.dispatchEvent(new Event("resize"));
    });
  });
}

function initSliders() {
  const container = document.getElementById("ttAccordionContainer");
  const defaults = makeTripleTParams();

  TRIPLET_SLIDER_GROUPS.forEach((grp, idx) => {
    const details = document.createElement("details");
    details.className = "param-group";
    if (idx === 1) details.open = true; // Open Discounting by default

    const summary = document.createElement("summary");
    summary.textContent = `${grp.group} (${grp.items.length})`;
    details.appendChild(summary);

    const listDiv = document.createElement("div");
    listDiv.className = "param-list";

    grp.items.forEach(item => {
      const defVal = defaults[item.id];
      const div = document.createElement("div");
      div.className = "slider-item";
      div.id = `wrap-${item.id}`;
      div.innerHTML = `
        <div class="slider-header">
          <span>${item.label}</span>
          <span id="val-${item.id}">${formatNum(defVal)} ${item.unit}</span>
        </div>
        <div class="orig-badge">Default: ${formatNum(defVal)} ${item.unit}</div>
        <input type="range" id="slider-${item.id}" min="${item.min}" max="${item.max}" step="${item.step}" value="${defVal}" />
      `;
      const slider = div.querySelector("input");
      slider.addEventListener("input", () => {
        const val = parseFloat(slider.value);
        ttParams[item.id] = val;
        document.getElementById(`val-${item.id}`).textContent = `${formatNum(val)} ${item.unit}`;
        div.classList.toggle("modified", Math.abs(val - defVal) > 1e-9);
      });
      listDiv.appendChild(div);
    });

    details.appendChild(listDiv);
    container.appendChild(details);
  });
}

function runCustomModel() {
  const statusEl = document.getElementById("ttSolveStatus");
  statusEl.textContent = "Optimising your custom Triple-T model...";
  setTimeout(() => {
    // Solves ONLY the single custom Triple-T model (1 dotted line)
    const customRes = runAllTripleT(ttParams, ["tiered_arisa"]);
    ttCustomRun = customRes.tiered_arisa;
    renderSummaryAndDiagnostics();
    render8Charts();
    renderDataTable();
    statusEl.textContent = "Custom Triple-T Overlaid (1 Dotted Line)";
  }, 20);
}

function resetDefaults() {
  ttParams = makeTripleTParams();
  ttCustomRun = null;
  const defaults = makeTripleTParams();
  TRIPLET_SLIDER_GROUPS.forEach(grp => {
    grp.items.forEach(item => {
      document.getElementById(`slider-${item.id}`).value = defaults[item.id];
      document.getElementById(`val-${item.id}`).textContent = `${formatNum(defaults[item.id])} ${item.unit}`;
      document.getElementById(`wrap-${item.id}`).classList.remove("modified");
    });
  });
  renderSummaryAndDiagnostics();
  render8Charts();
  renderDataTable();
  document.getElementById("ttSolveStatus").textContent = "Reset to Default Baselines";
}

function renderSummaryAndDiagnostics() {
  const tbody = document.querySelector("#ttSummaryTable tbody");
  const diagBoxTab1 = document.getElementById("ttDiagnosticsBoxTab1");
  const diagBoxTab4 = document.getElementById("ttDiagnosticsBox");
  if (!ttBaselineResults) return;

  const baseRuns = Object.values(ttBaselineResults);
  const allRows = ttCustomRun ? [...baseRuns, ttCustomRun] : baseRuns;

  tbody.innerHTML = allRows.map(r => {
    const s = r.summary;
    const isCustom = (r === ttCustomRun);
    const dotColor = isCustom ? "#0f172a" : (r.scen.id === "high_rho" ? "#717577" : r.scen.color);
    const label = isCustom ? "Your Custom Triple-T (Dotted)" : s.scenario;
    return `
      <tr style="${isCustom ? "background:#f0f9ff;" : ""}">
        <td><strong style="color:${dotColor};">●</strong> <strong>${label}</strong></td>
        <td class="num">${s.abate_2050_pct}%</td>
        <td class="num">${s.abate_2100_pct}%</td>
        <td class="num">+${s.peak_temp_C}°C</td>
        <td class="num">+${s.temp_2050_C}°C</td>
        <td class="num">+${s.temp_2100_C}°C</td>
        <td class="num">${s.REG_final}</td>
        <td class="num">${s.SEG_final_mean}</td>
        <td class="num"><strong>$${s.SCC_usd_per_t}</strong></td>
        <td class="num">${s.eff_rate_PRG_pct}%</td>
        <td class="num">${s.eff_rate_REG_pct}</td>
        <td class="num">${s.eff_rate_SEG_pct}</td>
      </tr>
    `;
  }).join("");

  const diagText = allRows.map(r => {
    const name = r === ttCustomRun ? "Your Custom Triple-T" : r.scen.label;
    const rateStr = r.scen.useSingleRate
      ? `Single Eff. Rate: ${(r.eff.PRG * 100).toFixed(2)}%`
      : `Eff. Rates (PRG/REG/SEG): ${(r.eff.PRG * 100).toFixed(2)}% / ${(r.eff.REG * 100).toFixed(2)}% / ${(r.eff.SEG * 100).toFixed(2)}%`;

    return `SCENARIO: ${name} | ΔW vs. BAU: +${r.welfareGainVsBAU.toFixed(3)} | SCC: $${Math.round(r.scc)}/tCO2 | ${rateStr}`;
  }).join("\n");

  if (diagBoxTab1) diagBoxTab1.textContent = diagText;
  if (diagBoxTab4) diagBoxTab4.textContent = diagText;
}

function render8Charts() {
  if (!ttBaselineResults) return;
  const baseRuns = Object.values(ttBaselineResults);

  // Slice plotted view to 28 observations (2025-2295) to hide the 2500 terminal cliff
  const nPlot = Math.min(28, baseRuns[0].sim.year.length);
  const years = baseRuns[0].sim.year.slice(0, nPlot);
  const yearsInt = years.slice(0, -1);
  const yearsElapsed = yearsInt.map(y => y - ttParams.start_year + 5);

  const shortLegendNames = {
    low_rho: "Stern",
    high_rho: "Nordhaus",
    tiered_arisa: "Triple-T",
    weitzman_gamma: "Gamma"
  };

  const chartDefs = [
    { div: "tt-chart-mu", title: "Optimal Emissions Control Rate μ(t)", yTitle: "Abatement Fraction (%)", x: years, yRange: [0, 108], getY: r => r.sim.mu_obs.slice(0, nPlot).map(v => v * 100) },
    { div: "tt-chart-temp", title: "Global Temperature Anomaly (°C)", yTitle: "°C Above Pre-Industrial", x: years, yRange: null, getY: r => r.sim.Temp.slice(0, nPlot) },
    { div: "tt-chart-reg", title: "Regeneratable Ecological Goods (REG)", yTitle: "Stock Index (0–1)", x: years, yRange: [0, 1.05], getY: r => r.sim.R.slice(0, nPlot) },
    { div: "tt-chart-seg", title: "Sovereign Ecological Goods (SEG)", yTitle: "Expected Stock (0–1)", x: years, yRange: [0, 1.05], getY: r => r.sim.S_mean.slice(0, nPlot) },
    { div: "tt-chart-emiss", title: "Net CO₂ Emissions (incl. Removal)", yTitle: "GtCO₂ / year", x: yearsInt, yRange: null, getY: r => r.sim.emissions.slice(0, nPlot - 1) },
    { div: "tt-chart-carbon", title: "Atmospheric Carbon Stock (M)", yTitle: "GtC", x: years, yRange: null, getY: r => r.sim.M.slice(0, nPlot) },
    { div: "tt-chart-dmg", title: "Economic Climate Damages (ω)", yTitle: "% of Gross Output", x: yearsInt, yRange: null, getY: r => r.sim.omega.slice(0, nPlot - 1).map(v => v * 100) },
    { div: "tt-chart-df", title: "Implied Discount Factor (PRG Track)", yTitle: "Weight (0–1)", x: yearsElapsed, yRange: [0, 1.05], getY: r => scenarioDiscountFactors(r.scen, "P", yearsElapsed) }
  ];

  const checkedIds = Array.from(document.querySelectorAll("#ttScenarioChecks input[type='checkbox']:checked")).map(c => c.value);

  chartDefs.forEach(cfg => {
    const traces = baseRuns
      .filter(r => checkedIds.includes(r.scen.id))
      .map(r => ({
        x: cfg.x,
        y: cfg.getY(r),
        name: shortLegendNames[r.scen.id] || r.scen.shortLabel,
        type: "scatter",
        mode: "lines",
        line: {
          color: r.scen.id === "high_rho" ? "#717577" : r.scen.color,
          width: r.scen.id === "tiered_arisa" ? 2.8 : 2.1,
          dash: "solid"
        }
      }));

    if (ttCustomRun) {
      traces.push({
        x: cfg.x,
        y: cfg.getY(ttCustomRun),
        name: "Custom",
        type: "scatter",
        mode: "lines",
        line: {
          color: "#0f172a",
          width: 3.0,
          dash: "dot"
        }
      });
    }

    const layout = {
      title: {
        text: cfg.title,
        x: 0.5,
        xanchor: "center",
        y: 0.94,
        font: { family: "Source Serif 4, Georgia, serif", size: 14, color: "#0f2942" }
      },
      font: { family: "Inter, sans-serif", color: "#162432", size: 11 },
      margin: { t: 58, r: 16, b: 68, l: 58 },
      height: 315,
      xaxis: {
        title: { text: cfg.div === "tt-chart-df" ? "Years from 2025" : "Year", standoff: 8 },
        gridcolor: "#e6eef0"
      },
      yaxis: { title: cfg.yTitle, gridcolor: "#e6eef0", ...(cfg.yRange ? { range: cfg.yRange } : {}) },
      legend: {
        orientation: "h",
        x: 0.5,
        xanchor: "center",
        y: -0.27,
        yanchor: "top",
        font: { size: 10 },
        tracegroupgap: 6
      },
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)"
    };

    Plotly.newPlot(cfg.div, traces, layout, {
      responsive: true,
      displayModeBar: true,
      displaylogo: false,
      modeBarButtonsToRemove: ["lasso2d", "select2d", "autoScale2d"]
    });
  });
}

function renderDataTable() {
  const table = document.getElementById("ttDataGrid");
  const focus = ttCustomRun || (ttBaselineResults && ttBaselineResults.tiered_arisa);
  if (!focus) return;
  const s = focus.sim;

  let html = `
    <thead>
      <tr>
        <th>Year</th><th>μ(t) Abate</th><th>Net Emiss (GtCO₂)</th><th>Carbon M (GtC)</th>
        <th>Temp (°C)</th><th>REG Stock</th><th>SEG Mean</th><th>Damages (%)</th><th>Consumption ($T)</th>
      </tr>
    </thead><tbody>
  `;
  for (let i = 0; i < s.year.length; i++) {
    html += `
      <tr>
        <td>${s.year[i]}</td>
        <td>${(s.mu_obs[i] * 100).toFixed(1)}%</td>
        <td>${i < s.emissions.length ? s.emissions[i].toFixed(2) : "—"}</td>
        <td>${s.M[i].toFixed(1)}</td>
        <td>+${s.Temp[i].toFixed(2)}°C</td>
        <td>${s.R[i].toFixed(3)}</td>
        <td>${s.S_mean[i].toFixed(3)}</td>
        <td>${i < s.omega.length ? (s.omega[i] * 100).toFixed(2) + "%" : "—"}</td>
        <td>${i < s.C.length ? "$" + s.C[i].toFixed(1) + "T" : "—"}</td>
      </tr>
    `;
  }
  table.innerHTML = html + "</tbody>";
}

function initParamTable() {
  const tbody = document.getElementById("ttParamTableBody");
  const defaults = makeTripleTParams();
  tbody.innerHTML = TRIPLET_SLIDER_GROUPS.flatMap(g =>
    g.items.map(item => `
      <tr>
        <td><strong>${item.label}</strong> (<code>${item.id}</code>)</td>
        <td class="num">${formatNum(defaults[item.id])}</td>
        <td>${item.unit || "—"}</td>
        <td>Range: ${item.min} to ${item.max} (${g.group})</td>
      </tr>
    `)
  ).join("");
}

function exportCSV() {
  const focus = ttCustomRun || (ttBaselineResults && ttBaselineResults.tiered_arisa);
  if (!focus) return;
  const s = focus.sim;
  const headers = ["Year", "Mu_Abate", "Emissions_GtCO2", "Carbon_GtC", "Temp_C", "REG_Stock", "SEG_Mean", "Omega_Dmg", "Consumption_TUSD"];
  const rows = s.year.map((yr, i) => [
    yr, s.mu_obs[i].toFixed(4),
    i < s.emissions.length ? s.emissions[i].toFixed(3) : "",
    s.M[i].toFixed(2), s.Temp[i].toFixed(3), s.R[i].toFixed(4), s.S_mean[i].toFixed(4),
    i < s.omega.length ? s.omega[i].toFixed(5) : "",
    i < s.C.length ? s.C[i].toFixed(2) : ""
  ].join(","));
  const link = document.createElement("a");
  link.href = encodeURI("data:text/csv;charset=utf-8," + [headers.join(","), ...rows].join("\n"));
  link.download = `TripleT_IAM_${ttCustomRun ? "Custom" : "Baseline"}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function formatNum(val) {
  if (Math.abs(val) >= 100) return val.toFixed(0);
  if (Math.abs(val) >= 1) return val.toFixed(2);
  if (Math.abs(val) >= 0.01) return val.toFixed(3);
  return val.toFixed(4);
}