/* ================================================================
   KONEKSI FRONTEND -> API BACKEND
   API Key/secret TIDAK disimpan di frontend.
   Cloudflare Worker meneruskan API Key ke Google Apps Script.
   ================================================================ */

const PROCUREMENT_API_URL =
  "https://procurement-api.fadhil-glory.workers.dev";

async function procurementApi(action, payload = {}) {
  if (!PROCUREMENT_API_URL || PROCUREMENT_API_URL.includes("ISI_URL_")) {
    throw new Error("URL API belum diatur.");
  }

  const requestBody = {
    ...payload,
    action: action
  };

  // Token sesi otomatis dikirim untuk seluruh proses selain login.
  if (action !== "login") {
    requestBody.token = getProcurementApiToken();
  }

  let response;
  try {
    response = await fetch(PROCUREMENT_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=UTF-8"
      },
      body: JSON.stringify(requestBody)
    });
  } catch (error) {
    throw new Error(
      "Tidak dapat terhubung ke server API. Periksa koneksi internet dan Cloudflare Worker."
    );
  }

  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error("Respons API tidak dapat dibaca sebagai JSON.");
  }

  if (!response.ok || result === null || result === undefined) {
    throw new Error(
      (result && result.message) ||
      `Permintaan API gagal (${response.status}).`
    );
  }

  // Apps Script mengirim data getData sebagai array langsung.
  if (action === "getData" && Array.isArray(result)) {
    return result;
  }

  // Login gagal harus dikembalikan ke handleLogin agar pesan
  // "password tidak valid" tampil, bukan dianggap error server.
  if (action === "login" && result && result.success !== true) {
    return result;
  }

  // Semua action lain wajib mengembalikan success: true.
  if (!result || result.success !== true) {
    throw new Error(
      (result && result.message) || "Permintaan API gagal."
    );
  }

  return Object.prototype.hasOwnProperty.call(result, "data")
    ? result.data
    : result;
}

function getProcurementApiToken() {
  return sessionStorage.getItem("procurement_api_token") || "";
}

/* ================================================================
   AKHIR KONEKSI FRONTEND -> API BACKEND
   ================================================================ */

/* ===================== JAVASCRIPT ASLI APLIKASI ===================== */

    // State Aplikasi
    let rawData = [];
    const dashboardFilterSelections = Object.create(null);

    // DATA KHUSUS DASHBOARD
    let dashboardFilteredData = [];
    let dashboardFilteredDataTanpaPeriode = [];

    // DATA KHUSUS DATA PROCUREMENT
    let procurementFilteredData = [];
    const procurementFilterSelections = Object.create(null);

    // Mapping Level -> Bidang -> Bagian

 const bidangByLevel = {
   "DIREKTORAT PENDIDIKAN": [
     "PENDIDIKAN",
     "SEKRETARIAT PENDIDIKAN",
     "BIDANG PENGEMBANGAN PENDIDIKAN",
     "KEUANGAN PENDIDIKAN"
   ],
   "YAYASAN": [
     "SEKRETARIAT",
     "KEUANGAN",
     "SPI"
   ]
 };

 const bagianByBidang = {
   "PENDIDIKAN": ["TKIT", "SDIT", "SMPIT", "SMAI", "SMKI"],
   "SEKRETARIAT PENDIDIKAN": [
     "BAGIAN UMUM (PENGADAAN)", "SEKRETARIS P", "TATA USAHA", "KEPEGAWAIAN",
     "BAGIAN UMUM (KERUMAHTANGGAAN)", "HUMAS & PEMASARAN",
     "BAGIAN UMUM (PEMELIHARAAN)", "INVESTASI MEMORIAL"
   ],
   "BIDANG PENGEMBANGAN PENDIDIKAN": [
     "BPP", "PENGEMBANGAN SDM", "PENGEMBANGAN KURIKULUM&PRO.UNGGULAN",
     "PENGEMBANGAN & PENJAMIN MUTU"
   ],
   "KEUANGAN PENDIDIKAN": ["KEU", "BENDAHARA", "BAGIAN AKUTANSI", "BAGIAN ANGGARAN"],
   "SEKRETARIAT": ["SEKRETARIS", "SDM", "ASSET MANAGEMENT", "TATA USAHA & HUMAS"],
   "KEUANGAN": ["YAYASAN"],
   "SPI": ["SPI"]
 };

 const periodeByLevel = {
   "DIREKTORAT PENDIDIKAN": ["2024/2025", "2025/2026", "2026/2027", "2027/2028"],
   "YAYASAN": ["2024", "2025", "2026", "2027", "2028"]
 };

 const kategoriFallbackByLevel = {
   "DIREKTORAT PENDIDIKAN": ["PENDIDIKAN", "DIREKTORAT PENDIDIKAN"],
   "YAYASAN": ["YAYASAN"]
 };

 // Chart instances
    let chartWorkStatus,
        chartPayStatus,
        chartDatabase,
        chartVendor,
        chartBagian,
        chartBidang,
        chartPendidikanDirektorat,
        chartRealisasiBulanan;

    // State khusus Dashboard Yayasan
    let yayasanFilteredData = [];
    const yayasanCharts = {};

    // =====================================================
    // NAVIGASI SIDEBAR / HALAMAN
    // =====================================================
    function showPage(pageName) {
      document.querySelectorAll('.page-section').forEach(page => {
        page.classList.remove('active');
      });

      const targetPage = document.getElementById(pageName);
      if (targetPage) {
        targetPage.classList.add('active');
      }

      document.querySelectorAll('.sidebar-menu').forEach(menu => {
        menu.classList.remove('active');
      });

      const activeMenu = document.querySelector(`.sidebar-menu[data-page="${pageName}"]`);
      if (activeMenu) {
        activeMenu.classList.add('active');
      }

      // Chart.js perlu dihitung ulang setelah container Dashboard kembali terlihat.
      if (pageName === 'dashboard' && typeof renderCharts === 'function') {
        setTimeout(() => {
          renderKPIs();
          renderExecutiveInsight();
          renderCharts();
          renderAdditionalDashboardCharts();
          renderChartRealisasiBulanan();
        }, 50);
      }

      if (pageName === 'laporanTahunan') {
        setTimeout(() => {
          populateAnnualMonthOptions();
          populateAnnualYearOptions();
          populateAnnualDimensionOptions();
          updateAnnualFilterSummary();
          renderAnnualReport();
        }, 50);
      }

      // Scroll kembali ke atas saat berpindah menu.
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // Inisialisasi saat window dimuat
    window.onload = function() {
      // Cek sesi login lokal
      if (sessionStorage.getItem("procurement_authenticated") === "true") {
        document.getElementById("loginOverlay").classList.add("hidden");
        showPage('dashboard');
        loadAllData();
      }
      populateDashboardFilterOptions();
      populateDataProcurementBagianOptions();
      populateDataProcurementFilters();
      applyStoredSettings();
      updateSettingsDatabaseInfo();
      document.addEventListener("click", event => {
        if (event.target.closest(".dashboard-filter-field")) return;
        document.querySelectorAll(".dashboard-filter-menu").forEach(menu => {
          menu.hidden = true;
        });
        document.querySelectorAll(".dashboard-filter-trigger").forEach(trigger => {
          trigger.setAttribute("aria-expanded", "false");
        });
      });
      document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;
        document.querySelectorAll(".dashboard-filter-menu").forEach(menu => {
          menu.hidden = true;
        });
        document.querySelectorAll(".dashboard-filter-trigger").forEach(trigger => {
          trigger.setAttribute("aria-expanded", "false");
        });
        document.querySelectorAll(".procurement-filter-menu").forEach(menu => {
          menu.hidden = true;
        });
        document.querySelectorAll(".procurement-filter-trigger").forEach(trigger => {
          trigger.setAttribute("aria-expanded", "false");
        });
      });
      document.addEventListener("click", event => {
        if (event.target.closest(".procurement-multi-filter")) return;
        document.querySelectorAll(".procurement-filter-menu").forEach(menu => {
          menu.hidden = true;
        });
        document.querySelectorAll(".procurement-filter-trigger").forEach(trigger => {
          trigger.setAttribute("aria-expanded", "false");
        });
      });
    };



    // =====================================================
    // DASHBOARD YAYASAN — DATA KHUSUS LEVEL YAYASAN
    // =====================================================

    function isYayasanRecord(item) {
      const level = String(item?.LEVEL || "").trim().toUpperCase();
      const kategori = String(item?.KATEGORI || "").trim().toUpperCase();
      return level === "YAYASAN" || kategori === "YAYASAN";
    }

    function yayasanNumber(v) {
      if (typeof v === "number") return Number.isFinite(v) ? v : 0;
      const s = String(v ?? "").trim();
      if (!s) return 0;
      const cleaned = s
        .replace(/[^\d,.-]/g, "")
        .replace(/\.(?=\d{3}(?:\D|$))/g, "")
        .replace(/,/g, ".");
      const n = Number(cleaned);
      return Number.isFinite(n) ? n : 0;
    }

    function yayasanEsc(v) {
      return String(v ?? "")
        .replace(/&/g,"&amp;").replace(/</g,"&lt;")
        .replace(/>/g,"&gt;").replace(/"/g,"&quot;")
        .replace(/'/g,"&#039;");
    }

    function populateYayasanDashboardFilters() {
      const base = Array.isArray(rawData) ? rawData.filter(isYayasanRecord) : [];
      const bidangEl = document.getElementById("yayasanFilterBidang");
      const bagianEl = document.getElementById("yayasanFilterBagian");
      const periodEl = document.getElementById("yayasanFilterPeriode");
      const ketEl = document.getElementById("yayasanFilterKeterangan");
      if (!bidangEl || !bagianEl || !periodEl || !ketEl) return;

      const old = {
        bidang: bidangEl.value,
        bagian: bagianEl.value,
        periode: periodEl.value,
        keterangan: ketEl.value
      };

      const bidangSet = [...new Set(base.map(d => String(d.BIDANG || "").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"id"));
      bidangEl.innerHTML = '<option value="">-- Semua Bidang --</option>' +
        bidangSet.map(v=>`<option value="${yayasanEsc(v)}">${yayasanEsc(v)}</option>`).join("");
      bidangEl.value = bidangSet.includes(old.bidang) ? old.bidang : "";

      const bagianBase = base.filter(d => !bidangEl.value || String(d.BIDANG||"").trim() === bidangEl.value);
      const bagianSet = [...new Set(bagianBase.map(d => String(d.BAGIAN || "").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"id"));
      bagianEl.innerHTML = '<option value="">-- Semua Bagian --</option>' +
        bagianSet.map(v=>`<option value="${yayasanEsc(v)}">${yayasanEsc(v)}</option>`).join("");
      bagianEl.value = bagianSet.includes(old.bagian) ? old.bagian : "";

      const yearSet = [...new Set(base.map(d => String(d.PERIODE_THN || "").trim()).filter(Boolean))]
        .sort((a,b) => {
          const na = Number((a.match(/\d{4}/)||["0"])[0]);
          const nb = Number((b.match(/\d{4}/)||["0"])[0]);
          return na-nb || a.localeCompare(b);
        });
      periodEl.innerHTML = '<option value="">-- Semua Tahun --</option>' +
        yearSet.map(v=>`<option value="${yayasanEsc(v)}">${yayasanEsc(v)}</option>`).join("");
      periodEl.value = yearSet.includes(old.periode) ? old.periode : "";

      const ketBase = base.filter(d =>
        (!bidangEl.value || String(d.BIDANG||"").trim() === bidangEl.value) &&
        (!bagianEl.value || String(d.BAGIAN||"").trim() === bagianEl.value)
      );
      const ketSet = [...new Set(ketBase.map(d => String(d.KETERANGAN || "").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"id"));
      ketEl.innerHTML = '<option value="">-- Semua Keterangan --</option>' +
        ketSet.map(v=>`<option value="${yayasanEsc(v)}">${yayasanEsc(v)}</option>`).join("");
      ketEl.value = ketSet.includes(old.keterangan) ? old.keterangan : "";
    }

    function applyYayasanDashboardFilters() {
      if (!Array.isArray(rawData)) return;

      populateYayasanDashboardFilters();

      const bidang = document.getElementById("yayasanFilterBidang")?.value || "";
      const bagian = document.getElementById("yayasanFilterBagian")?.value || "";
      const work = document.getElementById("yayasanFilterStatusPekerjaan")?.value || "";
      const cair = document.getElementById("yayasanFilterStatusPencairan")?.value || "";
      const periode = document.getElementById("yayasanFilterPeriode")?.value || "";
      const ket = document.getElementById("yayasanFilterKeterangan")?.value || "";

      yayasanFilteredData = rawData.filter(d => {
        if (!isYayasanRecord(d)) return false;
        return (!bidang || String(d.BIDANG||"").trim() === bidang) &&
          (!bagian || String(d.BAGIAN||"").trim() === bagian) &&
          (!work || String(d.STATUS_PEKERJAAN||"").trim().toUpperCase() === work.toUpperCase()) &&
          (!cair || String(d.STATUS_PENCAIRAN||"").trim().toUpperCase() === cair.toUpperCase()) &&
          (!periode || String(d.PERIODE_THN||"").trim() === periode) &&
          (!ket || String(d.KETERANGAN||"").trim() === ket);
      });

      const count = document.getElementById("yayasanDashboardDataCount");
      if (count) count.textContent = `${yayasanFilteredData.length.toLocaleString("id-ID")} Data Yayasan`;

      if (document.getElementById("dashboardYayasan")?.classList.contains("active")) {
        renderYayasanDashboard();
      }
    }

    function resetYayasanDashboardFilters() {
      ["yayasanFilterBidang","yayasanFilterBagian","yayasanFilterStatusPekerjaan",
       "yayasanFilterStatusPencairan","yayasanFilterPeriode","yayasanFilterKeterangan"]
       .forEach(id => { const el=document.getElementById(id); if(el) el.value=""; });
      populateYayasanDashboardFilters();
      applyYayasanDashboardFilters();
    }

    function destroyYayasanCharts() {
      Object.keys(yayasanCharts).forEach(key => {
        try { yayasanCharts[key]?.destroy(); } catch(e) {}
        delete yayasanCharts[key];
      });
    }

    function yayasanCenterPlugin() {
      return {
        id: "yayasanCenterText",
        afterDraw(chart, args, opts) {
          if (!chart.chartArea || !opts) return;
          const meta = chart.getDatasetMeta(0);
          if (!meta?.data?.length) return;
          const p = meta.data[0], ctx = chart.ctx;
          ctx.save();
          ctx.textAlign="center"; ctx.textBaseline="middle";
          ctx.font="700 9px 'Plus Jakarta Sans',Arial";
          ctx.fillStyle=opts.labelColor || "#8FA3BB";
          ctx.fillText(opts.label || "TOTAL", p.x, p.y + (opts.yOffset || -11));
          ctx.font="900 22px 'Plus Jakarta Sans',Arial";
          ctx.fillStyle=opts.valueColor || "#fff";
          ctx.shadowColor=opts.glowColor || "#26C9E8"; ctx.shadowBlur=9;
          ctx.fillText(String(opts.value ?? ""), p.x, p.y + (opts.yOffset || -11) + 20);
          ctx.restore();
        }
      };
    }

    function renderYayasanKPIs() {
      const data = Array.isArray(yayasanFilteredData) ? yayasanFilteredData : [];
      const sum = key => data.reduce((a,d)=>a+yayasanNumber(d[key]),0);
      const anggaran = sum("NOMINAL_ANGGARAN");
      const diajukan = sum("NOMINAL_DIAJUKAN");
      const realisasi = sum("REALISASI");
      const efisiensi = Math.max(0, diajukan - realisasi);
      const pct = anggaran > 0 ? realisasi / anggaran * 100 : 0;

      const map = {
        yayasanKpiAnggaran: formatRupiah(anggaran),
        yayasanKpiDiajukan: formatRupiah(diajukan),
        yayasanKpiRealisasi: formatRupiah(realisasi),
        yayasanKpiEfisiensi: formatRupiah(efisiensi),
        yayasanKpiPersen: pct.toFixed(2) + "%"
      };
      Object.entries(map).forEach(([id,v]) => {
        const el = document.getElementById(id);
        if (el) el.textContent = v;
      });

      /*
       * YoY Yayasan:
       * - Aktif saat satu tahun dipilih pada filter periode.
       * - Tahun pembanding otomatis = tahun sebelumnya.
       * - Filter bidang/bagian/status/keterangan tetap dipertahankan
       *   agar perbandingan apple-to-apple dengan filter aktif.
       */
      const selected = String(document.getElementById("yayasanFilterPeriode")?.value || "").trim();
      const yearMatch = selected.match(/^(\d{4})$/);
      const prev = yearMatch ? String(Number(yearMatch[1]) - 1) : "";

      const filterValue = id => String(document.getElementById(id)?.value || "").trim();
      const bidang = filterValue("yayasanFilterBidang");
      const bagian = filterValue("yayasanFilterBagian");
      const work = filterValue("yayasanFilterStatusPekerjaan");
      const cair = filterValue("yayasanFilterStatusPencairan");
      const ket = filterValue("yayasanFilterKeterangan");

      const prevData = prev
        ? (rawData || []).filter(d =>
            isYayasanRecord(d) &&
            String(d.PERIODE_THN || "").trim() === prev &&
            (!bidang || String(d.BIDANG || "").trim() === bidang) &&
            (!bagian || String(d.BAGIAN || "").trim() === bagian) &&
            (!work || String(d.STATUS_PEKERJAAN || "").trim().toUpperCase() === work.toUpperCase()) &&
            (!cair || String(d.STATUS_PENCAIRAN || "").trim().toUpperCase() === cair.toUpperCase()) &&
            (!ket || String(d.KETERANGAN || "").trim() === ket)
          )
        : [];

      const prevVals = {
        anggaran: prevData.reduce((a,d)=>a+yayasanNumber(d.NOMINAL_ANGGARAN),0),
        diajukan: prevData.reduce((a,d)=>a+yayasanNumber(d.NOMINAL_DIAJUKAN),0),
        realisasi: prevData.reduce((a,d)=>a+yayasanNumber(d.REALISASI),0)
      };
      prevVals.efisiensi = Math.max(0, prevVals.diajukan - prevVals.realisasi);
      prevVals.persen = prevVals.anggaran ? prevVals.realisasi / prevVals.anggaran * 100 : 0;

      const formatSignedPct = value => `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
      const formatSignedRp = value => `${value >= 0 ? "+" : "-"}${formatRupiah(Math.abs(value))}`;
      const formatSignedPoint = value => `${value >= 0 ? "+" : ""}${value.toFixed(2)} poin`;

      const setYoY = (id, current, previous, kind = "money") => {
        const el = document.getElementById(id);
        if (!el) return;

        if (!prev) {
          el.innerHTML = `<span class="yayasan-yoy yoy-flat"><i class="fa-solid fa-minus"></i><b>—</b></span><small>pilih tahun untuk YoY</small>`;
          return;
        }

        if (!prevData.length) {
          el.innerHTML = `<span class="yayasan-yoy yoy-new"><i class="fa-solid fa-circle-info"></i><b>Data ${prev} tidak tersedia</b></span><small>vs ${prev}</small>`;
          return;
        }

        const growth = previous === 0 ? (current > 0 ? 100 : 0) : (current - previous) / Math.abs(previous) * 100;
        const diff = current - previous;
        const flat = Math.abs(growth) < 0.05;
        const cls = flat ? "yoy-flat" : (growth >= 0 ? "yoy-up" : "yoy-down");
        const icon = flat ? "fa-minus" : (growth >= 0 ? "fa-arrow-trend-up" : "fa-arrow-trend-down");
        const diffText = kind === "pct" ? formatSignedPoint(diff) : formatSignedRp(diff);

        el.innerHTML =
          `<span class="yayasan-yoy ${cls}">` +
            `<i class="fa-solid ${icon}"></i>` +
            `<b>${formatSignedPct(growth)}</b>` +
          `</span>` +
          `<small>vs ${prev} • selisih ${diffText}</small>`;
      };

      setYoY("yayasanKpiYoYAnggaran", anggaran, prevVals.anggaran, "money");
      setYoY("yayasanKpiYoYDiajukan", diajukan, prevVals.diajukan, "money");
      setYoY("yayasanKpiYoYRealisasi", realisasi, prevVals.realisasi, "money");
      setYoY("yayasanKpiYoYEfisiensi", efisiensi, prevVals.efisiensi, "money");
      setYoY("yayasanKpiYoYPersen", pct, prevVals.persen, "pct");
    }

    function renderYayasanStatusCharts() {
      const data=yayasanFilteredData||[];
      const work={"DONE":0,"PROGRES":0,"PROSES PENCAIRAN HARGA":0,"PENDING":0};
      data.forEach(d=>{let s=String(d.STATUS_PEKERJAAN||"PENDING").trim().toUpperCase(); if(work[s]===undefined)s="PENDING"; work[s]++;});
      const payment={"CAIR TAGIHAN":0,"PROSES":0};
      data.forEach(d=>{let s=String(d.STATUS_PENCAIRAN||"PROSES").trim().toUpperCase(); if(payment[s]===undefined)s="PROSES"; payment[s]++;});
      const db={"DONE":0,"PENDING":0};
      data.forEach(d=>{String(d.DATABASE||"PENDING").trim().toUpperCase()==="DONE"?db.DONE++:db.PENDING++;});

      const common=(labels,values,colors,canvasId,key,opts={})=>{
        const canvas=document.getElementById(canvasId); if(!canvas)return;
        try{yayasanCharts[key]?.destroy();}catch(e){}
        const total=values.reduce((a,b)=>a+b,0);
        yayasanCharts[key]=new Chart(canvas,{
          type:"doughnut",plugins:[yayasanCenterPlugin()],
          data:{labels,datasets:[{data:values,backgroundColor:colors,borderColor:"#071B38",borderWidth:3,spacing:2}]},
          options:{responsive:true,maintainAspectRatio:false,cutout:opts.cutout||"67%",rotation:opts.rotation??-90,circumference:opts.circumference??360,
            plugins:{yayasanCenterText:{label:opts.centerLabel||"TOTAL",value:opts.centerValue??total,valueColor:"#fff",labelColor:"#8FA3BB",glowColor:colors[0],yOffset:opts.yOffset??0},
              legend:{position:"bottom",labels:{color:"#D7E2EF",usePointStyle:true,pointStyle:"circle",boxWidth:7,boxHeight:7,padding:10,font:{family:"'Plus Jakarta Sans',Arial",size:8,weight:"700"}}},
              tooltip:{backgroundColor:"rgba(4,15,35,.97)",borderColor:"#26C9E8",borderWidth:1,callbacks:{label:c=>{const v=Number(c.raw||0),t=total||1;return `${c.label}: ${v} (${(v/t*100).toFixed(1)}%)`;}}}
            }}
        });
      };
      common(["DONE","PROGRES","PROSES PENCAIRAN HARGA","PENDING"],[work.DONE,work.PROGRES,work["PROSES PENCAIRAN HARGA"],work.PENDING],["#22D7D4","#26C9E8","#D957E8","#FF9F5A"],"yayasanChartStatusPekerjaan","work",{centerLabel:"TOTAL",centerValue:data.length});
      common(["CAIR TAGIHAN","PROSES"],[payment["CAIR TAGIHAN"],payment.PROSES],["#22D7D4","#D957E8"],"yayasanChartStatusPencairan","payment",{centerLabel:"TOTAL",centerValue:data.length});
      const dbPct=data.length?db.DONE/data.length*100:0;
      common(["DONE","PENDING"],[db.DONE,db.PENDING],["#28D6C8","#FF9F5A"],"yayasanChartStatusDatabase","db",{centerLabel:"DONE",centerValue:dbPct.toFixed(0)+"%",rotation:-90,circumference:180,yOffset:-58});

      const wt=document.getElementById("yayasanStatusWorkTotal"); if(wt)wt.textContent=`TOTAL ${data.length}`;
      const pt=document.getElementById("yayasanStatusPaymentTotal"); if(pt)pt.textContent=`TOTAL ${data.length}`;
      const makeSummary=(id,items,total)=>{const el=document.getElementById(id);if(!el)return;el.innerHTML=items.map(x=>`<div class="status-summary-item" style="--status-color:${x[2]}"><div class="status-summary-label"><span class="status-dot"></span><span>${x[0]}</span></div><strong>${x[1]}</strong><small>${total?(x[1]/total*100).toFixed(0):0}%</small></div>`).join("");};
      makeSummary("yayasanStatusWorkSummary",[["DONE",work.DONE,"#22D7D4"],["PROGRES",work.PROGRES,"#26C9E8"],["PROSES",work["PROSES PENCAIRAN HARGA"],"#D957E8"],["PENDING",work.PENDING,"#FF9F5A"]],data.length);
      makeSummary("yayasanStatusPaymentSummary",[["CAIR TAGIHAN",payment["CAIR TAGIHAN"],"#22D7D4"],["PROSES",payment.PROSES,"#D957E8"]],data.length);

      const ds=document.getElementById("yayasanDatabaseSummary");
      if(ds){const p=data.length?db.PENDING/data.length*100:0;ds.innerHTML=`<div class="database-summary-item done"><span><i class="status-dot"></i> DONE</span><strong>${db.DONE}</strong><small>${dbPct.toFixed(0)}%</small></div><div class="database-summary-divider"></div><div class="database-summary-item pending"><span><i class="status-dot"></i> PENDING</span><strong>${db.PENDING}</strong><small>${p.toFixed(0)}%</small></div>`;}
    }

    function renderYayasanVendorAndAnalytics() {
      const data=yayasanFilteredData||[];
      const vendor={};
      data.forEach(d=>{const v=String(d.VENDOR||"Lainnya").trim()||"Lainnya";vendor[v]=(vendor[v]||0)+yayasanNumber(d.REALISASI);});
      const vendors=Object.entries(vendor).sort((a,b)=>b[1]-a[1]).slice(0,5);
      const vc=document.getElementById("yayasanChartTopVendor");
      if(vc){
        try{yayasanCharts.vendor?.destroy();}catch(e){}
        yayasanCharts.vendor=new Chart(vc,{type:"bar",data:{labels:vendors.map(x=>x[0]),datasets:[{label:"Realisasi",data:vendors.map(x=>x[1]),backgroundColor:["#26C9E8","#22D7D4","#7B61FF","#D957E8","#FF9F5A"],borderRadius:5,borderSkipped:false}]},options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>`Realisasi: ${formatRupiah(c.raw)}`}}},scales:{x:{beginAtZero:true,ticks:{color:"#8FA3BB",callback:v=>formatRupiahSingkat(v)},grid:{color:"rgba(71,85,105,.16)"}},y:{ticks:{color:"#D7E2EF",font:{size:8}},grid:{display:false}}}}});
      }

      const byBagian={};
      data.forEach(d=>{
        const b=String(d.BAGIAN||"Tanpa Bagian").trim()||"Tanpa Bagian";
        if(!byBagian[b])byBagian[b]={anggaran:0,realisasi:0,jumlahPengadaan:0};
        byBagian[b].anggaran+=yayasanNumber(d.NOMINAL_ANGGARAN);
        byBagian[b].realisasi+=yayasanNumber(d.REALISASI);
        byBagian[b].jumlahPengadaan+=1;
      });

      const bag=Object.entries(byBagian)
        .sort((a,b)=>b[1].realisasi-a[1].realisasi)
        .slice(0,8);
      const bagianJumlahPengadaan=bag.map(x=>x[1].jumlahPengadaan);
      const bc=document.getElementById("yayasanChartRealisasiBagian");

      if(bc){
        try{yayasanCharts.bagian?.destroy();}catch(e){}

        yayasanCharts.bagian=new Chart(bc,{
          type:"bar",
          data:{
            labels:bag.map(x=>x[0]),
            datasets:[
              {
                type:"bar",
                label:"Anggaran",
                data:bag.map(x=>x[1].anggaran),
                backgroundColor:"#D946EF",
                borderColor:"#F5B8FF",
                borderWidth:1,
                borderRadius:4,
                borderSkipped:false,
                order:2
              },
              {
                type:"bar",
                label:"Realisasi",
                data:bag.map(x=>x[1].realisasi),
                backgroundColor:"#06B6D4",
                borderColor:"#8BF5FF",
                borderWidth:1,
                borderRadius:4,
                borderSkipped:false,
                order:2
              },
              {
                type:"line",
                label:"Jumlah Pengadaan",
                data:bagianJumlahPengadaan,
                yAxisID:"yJumlahPengadaan",
                borderColor:"#FF9F5A",
                backgroundColor:"#FF9F5A",
                borderWidth:2.5,
                tension:.35,
                cubicInterpolationMode:"monotone",
                pointRadius:4,
                pointHoverRadius:6,
                pointBackgroundColor:"#FFB86B",
                pointBorderColor:"#FFFFFF",
                pointBorderWidth:1.5,
                fill:false,
                spanGaps:true,
                order:1
              }
            ]
          },
          options:{
            responsive:true,
            maintainAspectRatio:false,
            interaction:{intersect:false,mode:"index"},
            plugins:{
              legend:{
                position:"top",
                labels:{
                  color:"#cbd5e1",
                  font:{size:9,weight:"600"},
                  usePointStyle:true,
                  pointStyleWidth:14,
                  padding:12
                }
              },
              tooltip:{
                backgroundColor:"rgba(4,15,32,.97)",
                titleColor:"#FFFFFF",
                bodyColor:"#DDEBFA",
                borderColor:"rgba(25,199,255,.45)",
                borderWidth:1,
                padding:9,
                callbacks:{
                  label:function(context){
                    const label=context.dataset.label||"";
                    if(label==="Jumlah Pengadaan"){
                      return label+": "+Number(context.parsed.y||0).toLocaleString("id-ID")+" pengadaan";
                    }
                    return label+": "+formatRupiah(context.parsed.y||0);
                  }
                }
              }
            },
            scales:{
              x:{
                ticks:{color:"#cbd5e1",font:{size:8,weight:"600"},maxRotation:18,minRotation:18},
                grid:{color:"rgba(25,199,255,0.07)"}
              },
              y:{
                beginAtZero:true,
                position:"left",
                ticks:{color:"#94a3b8",font:{size:8},callback:value=>formatRupiahSingkat(value)},
                grid:{color:"rgba(25,199,255,0.08)"}
              },
              yJumlahPengadaan:{
                beginAtZero:true,
                position:"right",
                suggestedMax:Math.max(...bagianJumlahPengadaan,1)+2,
                ticks:{
                  color:"#FFB347",
                  font:{size:8,weight:"700"},
                  precision:0,
                  stepSize:1,
                  callback:value=>Number(value).toLocaleString("id-ID")
                },
                grid:{drawOnChartArea:false},
                border:{display:false}
              }
            }
          }
        });
      }

      const byBidang={};
      data.forEach(d=>{
        const b=String(d.BIDANG||"Tanpa Bidang").trim()||"Tanpa Bidang";
        if(!byBidang[b])byBidang[b]={anggaran:0,diajukan:0,realisasi:0};
        byBidang[b].anggaran+=yayasanNumber(d.NOMINAL_ANGGARAN);
        byBidang[b].diajukan+=yayasanNumber(d.NOMINAL_DIAJUKAN);
        byBidang[b].realisasi+=yayasanNumber(d.REALISASI);
      });

      const maxA=Math.max(1,...Object.values(byBidang).map(x=>x.anggaran));
      const list=document.getElementById("yayasanBidangSummaryList");

      if(list){
        const entries=Object.entries(byBidang)
          .sort((a,b)=>b[1].realisasi-a[1].realisasi);

        list.innerHTML=entries.length ? entries.map(([name,v])=>{
          const anggaran=Math.max(0,v.anggaran);
          const diajukan=Math.max(0,v.diajukan);
          const realisasi=Math.max(0,v.realisasi);
          const efisiensi=Math.max(0,diajukan-realisasi);
          const realPct=anggaran ? Math.max(0,Math.min(100,realisasi/anggaran*100)) : 0;
          const donutDeg=(realPct*3.6).toFixed(2);
          const widthA=Math.min(100,anggaran/maxA*100);
          const widthD=Math.min(100,diajukan/maxA*100);
          const widthR=Math.min(100,realisasi/maxA*100);

          return `<div class="yayasan-bidang-summary-row">
            <div class="yayasan-bidang-donut" style="--bidang-pct:${donutDeg}deg" aria-label="Realisasi ${realPct.toFixed(1)} persen">
              <span>${realPct.toFixed(1)}%</span>
            </div>

            <div class="yayasan-bidang-main">
              <div class="yayasan-bidang-name">
                <strong>${yayasanEsc(name)}</strong>
                <span>${realPct.toFixed(1)}%</span>
              </div>

              <div class="yayasan-bidang-metric">
                <span class="yayasan-bidang-label">Anggaran</span>
                <span class="yayasan-bidang-track"><span class="yayasan-bidang-fill anggaran" style="width:${widthA}%"></span></span>
                <strong>${formatRupiah(anggaran)}</strong>
              </div>

              <div class="yayasan-bidang-metric">
                <span class="yayasan-bidang-label">Diajukan</span>
                <span class="yayasan-bidang-track"><span class="yayasan-bidang-fill diajukan" style="width:${widthD}%"></span></span>
                <strong>${formatRupiah(diajukan)}</strong>
              </div>

              <div class="yayasan-bidang-metric">
                <span class="yayasan-bidang-label">Realisasi</span>
                <span class="yayasan-bidang-track"><span class="yayasan-bidang-fill realisasi" style="width:${widthR}%"></span></span>
                <strong>${formatRupiah(realisasi)}</strong>
              </div>
            </div>

            <div class="yayasan-bidang-efficiency">
              <span class="yayasan-efficiency-icon"><i class="fa-solid fa-arrow-trend-down"></i></span>
              <span>
                <small>Efisiensi</small>
                <strong>${formatRupiah(efisiensi)}</strong>
              </span>
            </div>
          </div>`;
        }).join("") : '<div class="bidang-summary-empty"><i class="fa-solid fa-chart-simple"></i><span>Belum ada data Yayasan sesuai filter.</span></div>';
      }
    }


    function renderYayasanLatest() {
      const el = document.getElementById("yayasanLatestProcurement");
      if (!el) return;

      const yearFilter = String(document.getElementById("yayasanTrendYearFilter")?.value || "").trim();
      const baseData = (Array.isArray(yayasanFilteredData) ? yayasanFilteredData : [])
        .filter(d => !yearFilter || String(d.PERIODE_THN || "").trim() === yearFilter);

      const isStatusMatch = d => {
        const work = String(d.STATUS_PEKERJAAN || "").trim().toUpperCase();
        const payment = String(d.STATUS_PENCAIRAN || "").trim().toUpperCase();
        // Gunakan OR: DONE + PROSES pencairan tetap wajib masuk ke daftar.
        return work === "PROGRES" || payment === "PROSES";
      };

      const matchingData = baseData.filter(isStatusMatch);
      const dateValue = d => d.TANGGAL_PPA || d.TGL_PPA || d.TGL_SELESAI_PEKERJAAN || "";
      const timeValue = d => {
        const raw = dateValue(d);
        const parsed = new Date(raw).getTime();
        return Number.isFinite(parsed) ? parsed : 0;
      };

      let arr;
      let fallbackMode = false;
      if (matchingData.length) {
        arr = [...matchingData].sort((a, b) => timeValue(b) - timeValue(a));
      } else {
        // Jika tidak ada PROGRES atau PROSES pada tahun/filter terpilih,
        // tampilkan 10 pekerjaan dengan nominal anggaran terbesar.
        fallbackMode = true;
        arr = [...baseData]
          .sort((a, b) => yayasanNumber(b.NOMINAL_ANGGARAN) - yayasanNumber(a.NOMINAL_ANGGARAN))
          .slice(0, 10);
      }

      if (!arr.length) {
        el.innerHTML = '<tr><td colspan="9" class="latest-empty">Belum ada data Yayasan untuk tahun/filter yang dipilih.</td></tr>';
        return;
      }

      const workBadge = value => {
        const status = String(value || "—").trim();
        const cls = status.toLowerCase().replace(/\s+/g, "-");
        return `<span class="latest-status ${yayasanEsc(cls)}">${yayasanEsc(status)}</span>`;
      };
      const paymentBadge = value => {
        const status = String(value || "—").trim();
        const cls = status.toUpperCase() === "PROSES" ? "proses" :
                    (status.toUpperCase() === "CAIR" || status.toUpperCase() === "CAIR TAGIHAN" ? "cair" : "done");
        return `<span class="latest-status ${cls}">${yayasanEsc(status)}</span>`;
      };

      el.innerHTML = arr.map(d => `
        <tr${fallbackMode ? ' class="latest-fallback-row"' : ''}>
          <td class="latest-id">${yayasanEsc(d.ID || "—")}</td>
          <td>${yayasanEsc(dateValue(d) || "—")}</td>
          <td>${yayasanEsc(d.BIDANG || "—")}</td>
          <td>${yayasanEsc(d.SUB_BAGIAN || "—")}</td>
          <td class="latest-plan" title="${yayasanEsc(d.RENCANA_ANGGARAN_KERJA || "")}">${yayasanEsc(d.RENCANA_ANGGARAN_KERJA || "—")}</td>
          <td class="latest-money">${formatRupiah(yayasanNumber(d.NOMINAL_ANGGARAN))}</td>
          <td class="latest-money latest-real">${formatRupiah(yayasanNumber(d.REALISASI))}</td>
          <td>${workBadge(d.STATUS_PEKERJAAN)}</td>
          <td>${paymentBadge(d.STATUS_PENCAIRAN)}</td>
        </tr>
      `).join("");
    }

    function renderYayasanTrend() {
      const canvas=document.getElementById("yayasanChartTrend");
      if(!canvas || typeof Chart==="undefined") return;

      const data=yayasanFilteredData||[];
      const yearFilter=String(document.getElementById("yayasanTrendYearFilter")?.value||"").trim();

      const years=[...new Set(
        data.map(d=>String(d.PERIODE_THN||"").trim()).filter(Boolean)
      )].sort((a,b)=>Number((a.match(/\d{4}/)||["0"])[0])-Number((b.match(/\d{4}/)||["0"])[0]));

      const selectedYears=yearFilter?[yearFilter]:years;
      const labels=["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
      const colors=["#26C9E8","#7B61FF","#F04FA8","#FFB347","#22D7D4","#D8A7FF"];

      const datasets=selectedYears.map((yr,idx)=>{
        const vals=Array(12).fill(0);

        data
          .filter(d=>String(d.PERIODE_THN||"").trim()===yr)
          .forEach(d=>{
            const parsed=getReportMonthFromTimeline(d);
            if(parsed && Number.isInteger(parsed.month) && parsed.month>=0 && parsed.month<12){
              vals[parsed.month]+=yayasanNumber(d.REALISASI);
            }
          });

        const color=colors[idx%colors.length];

        return {
          label:yr,
          data:vals,
          borderColor:color,
          borderWidth:2.2,
          backgroundColor:function(context){
            const chart=context.chart;
            const area=chart.chartArea;
            if(!area) return color+"30";
            const gradient=chart.ctx.createLinearGradient(0,area.top,0,area.bottom);
            gradient.addColorStop(0,color+"78");
            gradient.addColorStop(.35,color+"4C");
            gradient.addColorStop(.72,color+"20");
            gradient.addColorStop(1,color+"03");
            return gradient;
          },
          fill:true,
          tension:.48,
          cubicInterpolationMode:"monotone",
          pointRadius:0,
          pointHoverRadius:3.5,
          pointBackgroundColor:"#FFFFFF",
          pointBorderColor:color,
          pointBorderWidth:1.5,
          pointHoverBackgroundColor:"#FFFFFF",
          pointHoverBorderColor:color,
          pointHoverBorderWidth:2,
          borderCapStyle:"round",
          borderJoinStyle:"round",
          spanGaps:true,
          order:idx
        };
      });

      const trendCartPointsPlugin={
        id:"trendCartPointsYayasan",
        afterDatasetsDraw(chart){
          const ctx=chart.ctx;

          chart.data.datasets.forEach((dataset,datasetIndex)=>{
            const meta=chart.getDatasetMeta(datasetIndex);
            if(!meta || meta.hidden) return;

            const color=dataset.borderColor || "#26C9E8";

            meta.data.forEach((point,pointIndex)=>{
              const value=dataset.data[pointIndex];
              if(value===null || value===undefined || !Number.isFinite(Number(value))) return;

              const x=point.x;
              const y=point.y;

              ctx.save();
              ctx.translate(x,y);
              ctx.lineWidth=1.7;
              ctx.lineCap="round";
              ctx.lineJoin="round";
              ctx.strokeStyle="#FFFFFF";
              ctx.fillStyle=color;

              ctx.beginPath();
              ctx.moveTo(-7,-6);
              ctx.lineTo(-4,-6);
              ctx.lineTo(-2.5,-3);
              ctx.lineTo(7,-3);
              ctx.stroke();

              ctx.beginPath();
              ctx.moveTo(-3,-3);
              ctx.lineTo(7,-3);
              ctx.lineTo(5,5);
              ctx.lineTo(-1,5);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              ctx.fillStyle="#FFFFFF";
              ctx.beginPath();
              ctx.arc(.5,8,1.5,0,Math.PI*2);
              ctx.arc(5,8,1.5,0,Math.PI*2);
              ctx.fill();

              ctx.shadowColor=color;
              ctx.shadowBlur=7;
              ctx.strokeStyle=color;
              ctx.globalAlpha=.8;
              ctx.beginPath();
              ctx.moveTo(-3,-3);
              ctx.lineTo(7,-3);
              ctx.stroke();

              ctx.restore();
            });
          });
        }
      };

      try{yayasanCharts.trend?.destroy();}catch(e){}

      yayasanCharts.trend=new Chart(canvas,{
        type:"line",
        plugins:[trendCartPointsPlugin],
        data:{labels,datasets},
        options:{
          responsive:true,
          maintainAspectRatio:false,
          interaction:{mode:"index",intersect:false},
          plugins:{
            legend:{
              position:"top",
              labels:{
                color:"#D7E2EF",
                usePointStyle:true,
                boxWidth:10,
                padding:12,
                font:{size:8,weight:"700"}
              }
            },
            tooltip:{
              backgroundColor:"rgba(4,15,32,.97)",
              borderColor:"rgba(25,199,255,.45)",
              borderWidth:1,
              callbacks:{
                label:c=>`${c.dataset.label}: ${formatRupiah(c.raw)}`
              }
            }
          },
          scales:{
            x:{
              ticks:{color:"#8FA3BB",font:{size:8}},
              grid:{color:"rgba(71,85,105,.10)"}
            },
            y:{
              beginAtZero:true,
              ticks:{color:"#8FA3BB",callback:v=>formatRupiahSingkat(v)},
              grid:{color:"rgba(71,85,105,.13)"}
            }
          }
        }
      });
    }

    function populateYayasanTrendYears() {
      const el=document.getElementById("yayasanTrendYearFilter"); if(!el)return;
      const current=el.value;
      const years=[...new Set((rawData||[]).filter(isYayasanRecord).map(d=>String(d.PERIODE_THN||"").trim()).filter(Boolean))]
        .sort((a,b)=>Number((a.match(/\d{4}/)||["0"])[0])-Number((b.match(/\d{4}/)||["0"])[0]));
      el.innerHTML='<option value="">Semua Tahun</option>'+years.map(y=>`<option value="${yayasanEsc(y)}">${yayasanEsc(y)}</option>`).join("");
      if(years.includes(current))el.value=current;
    }

    function renderYayasanDashboard() {
      if(!Array.isArray(rawData)) return;
      if(!yayasanFilteredData.length && rawData.some(isYayasanRecord) && !document.getElementById("yayasanFilterBidang")?.value &&
         !document.getElementById("yayasanFilterBagian")?.value && !document.getElementById("yayasanFilterPeriode")?.value) {
        applyYayasanDashboardFilters();
        return;
      }
      populateYayasanTrendYears();
      renderYayasanKPIs();
      renderYayasanStatusCharts();
      renderYayasanVendorAndAnalytics();
      renderYayasanLatest();
      renderYayasanTrend();
    }

    // =====================================================
    // PENGATURAN APLIKASI
    // =====================================================
    const SETTINGS_KEY = "procurement_app_settings";

    const DEFAULT_APP_SETTINGS = {
      neon: true,
      animation: true,
      compactTable: false,
      defaultPeriod: "2026/2027",
      confirmDelete: true,
      confirmLogout: true
    };

    function getAppSettings() {
      try {
        const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
        return Object.assign({}, DEFAULT_APP_SETTINGS, saved);
      } catch (err) {
        return Object.assign({}, DEFAULT_APP_SETTINGS);
      }
    }

    function applyStoredSettings() {
      const cfg = getAppSettings();

      const neon = document.getElementById("settingNeon");
      const animation = document.getElementById("settingAnimation");
      const compact = document.getElementById("settingCompactTable");
      const period = document.getElementById("settingDefaultPeriod");
      const confirmDelete = document.getElementById("settingConfirmDelete");
      const confirmLogout = document.getElementById("settingConfirmLogout");

      if (neon) neon.checked = !!cfg.neon;
      if (animation) animation.checked = !!cfg.animation;
      if (compact) compact.checked = !!cfg.compactTable;
      if (period) period.value = cfg.defaultPeriod || "2026/2027";
      if (confirmDelete) confirmDelete.checked = !!cfg.confirmDelete;
      if (confirmLogout) confirmLogout.checked = !!cfg.confirmLogout;

      document.body.classList.toggle("reduce-animations", !cfg.animation);
      document.body.classList.toggle("settings-neon-off", !cfg.neon);
      document.body.classList.toggle("compact-table", !!cfg.compactTable);

      // Default periode hanya diterapkan ketika Dashboard belum memilih periode.
      const dashPeriod = document.getElementById("filterPeriodeThn");
      if (dashPeriod && !getDashboardFilterValues("filterPeriodeThn").length) {
        dashboardFilterSelections.filterPeriodeThn = [cfg.defaultPeriod || "2026/2027"];
      }
      updateDashboardPeriodBadge();
    }

    function collectSettings() {
      return {
        neon: document.getElementById("settingNeon")?.checked ?? true,
        animation: document.getElementById("settingAnimation")?.checked ?? true,
        compactTable: document.getElementById("settingCompactTable")?.checked ?? false,
        defaultPeriod: document.getElementById("settingDefaultPeriod")?.value || "",
        confirmDelete: document.getElementById("settingConfirmDelete")?.checked ?? true,
        confirmLogout: document.getElementById("settingConfirmLogout")?.checked ?? true
      };
    }

    function previewSettings() {
      const cfg = collectSettings();
      document.body.classList.toggle("reduce-animations", !cfg.animation);
      document.body.classList.toggle("settings-neon-off", !cfg.neon);
      document.body.classList.toggle("compact-table", !!cfg.compactTable);
    }

    function saveAllSettings(showMessage = true) {
      const cfg = collectSettings();
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(cfg));
      previewSettings();

      if (showMessage) {
        showSettingsToast("Pengaturan berhasil disimpan");
      }
    }

    function clearLocalSettings() {
      if (!confirm("Kembalikan seluruh pengaturan aplikasi ke default?")) return;
      localStorage.removeItem(SETTINGS_KEY);
      applyStoredSettings();
      saveAllSettings(false);
      showSettingsToast("Pengaturan dikembalikan ke default");
    }

    function showSettingsToast(message) {
      const toast = document.getElementById("settingsToast");
      if (!toast) return;
      const span = toast.querySelector("span");
      if (span) span.textContent = message;
      toast.classList.add("show");
      clearTimeout(window.__settingsToastTimer);
      window.__settingsToastTimer = setTimeout(() => {
        toast.classList.remove("show");
      }, 2200);
    }

    function updateSettingsDatabaseInfo() {
      const data = Array.isArray(rawData) ? rawData : [];

      const vendors = new Set(
        data.map(x => String(x.VENDOR || "").trim()).filter(Boolean)
      );
      const bidang = new Set(
        data.map(x => String(x.BIDANG || "").trim()).filter(Boolean)
      );

      const totalEl = document.getElementById("settingTotalData");
      const vendorEl = document.getElementById("settingTotalVendor");
      const bidangEl = document.getElementById("settingTotalBidang");
      const lastEl = document.getElementById("settingLastLoad");
      const bagianEl = document.getElementById("settingBagianCount");

      if (totalEl) totalEl.textContent = data.length.toLocaleString("id-ID");
      if (vendorEl) vendorEl.textContent = vendors.size.toLocaleString("id-ID");
      if (bidangEl) bidangEl.textContent = bidang.size.toLocaleString("id-ID");
      if (lastEl) lastEl.textContent =
        "Terakhir dimuat: " + new Date().toLocaleString("id-ID");

      const bagian = new Set(
        data.map(x => String(x.BAGIAN || "").trim()).filter(Boolean)
      );
      if (bagianEl) bagianEl.textContent = bagian.size.toLocaleString("id-ID") + " pilihan";
    }

    function refreshFromSettings() {
      const status = document.getElementById("settingDbStatus");
      if (status) {
        status.innerHTML = '<i class="fa-solid fa-rotate fa-spin"></i> Memuat...';
      }

      loadAllData();

      setTimeout(() => {
        updateSettingsDatabaseInfo();
        if (status) {
          status.innerHTML = '<i class="fa-solid fa-circle"></i> Terhubung';
        }
        showSettingsToast("Database berhasil direfresh");
      }, 700);
    }

    // Hook ke pemuatan data utama agar statistik Pengaturan selalu ikut diperbarui.
    const __originalUpdateSettingsDatabaseInfo = updateSettingsDatabaseInfo;


    // =====================================================
    // LAPORAN PROCUREMENT - FILTER TERPISAH DARI DASHBOARD
    // =====================================================
    let reportFilteredData = [];
    let reportTrendFilteredData = [];
    let reportTrendChart = null;

    // =====================================================
    // LAPORAN PERBANDINGAN PENGADAAN TAHUNAN
    // =====================================================
    let annualBudgetChart = null;
    let annualRealizationChart = null;
    let annualEfficiencyChart = null;
    let annualVolumeChart = null;

    // =====================================================
    // FILTER RENTANG BULAN — URUTAN TAHUN AJARAN JULI → JUNI
    // Nilai 0 = Juli, ... 11 = Juni.
    // =====================================================
    const PROCUREMENT_ACADEMIC_MONTHS = [
      {value:"0", label:"Juli", short:"Jul"},
      {value:"1", label:"Agustus", short:"Agu"},
      {value:"2", label:"September", short:"Sep"},
      {value:"3", label:"Oktober", short:"Okt"},
      {value:"4", label:"November", short:"Nov"},
      {value:"5", label:"Desember", short:"Des"},
      {value:"6", label:"Januari", short:"Jan"},
      {value:"7", label:"Februari", short:"Feb"},
      {value:"8", label:"Maret", short:"Mar"},
      {value:"9", label:"April", short:"Apr"},
      {value:"10", label:"Mei", short:"Mei"},
      {value:"11", label:"Juni", short:"Jun"}
    ];

    function populateProcurementMonthSelect(id, defaultValue) {
      const el = document.getElementById(id);
      if (!el) return;
      const current = el.value;
      el.innerHTML = "";
      PROCUREMENT_ACADEMIC_MONTHS.forEach(month => {
        const opt = document.createElement("option");
        opt.value = month.value;
        opt.textContent = month.label;
        el.appendChild(opt);
      });
      const target = current !== "" && [...el.options].some(o => o.value === current)
        ? current
        : String(defaultValue);
      el.value = target;
    }

    function getAcademicMonthRange(startId, endId) {
      let start = Number(document.getElementById(startId)?.value ?? 0);
      let end = Number(document.getElementById(endId)?.value ?? 11);
      if (!Number.isFinite(start)) start = 0;
      if (!Number.isFinite(end)) end = 11;
      start = Math.max(0, Math.min(11, start));
      end = Math.max(0, Math.min(11, end));
      if (start > end) [start, end] = [end, start];
      return {start, end};
    }

    function procurementMonthRangeLabel(start, end, short=false) {
      const a = PROCUREMENT_ACADEMIC_MONTHS[start]?.[short ? "short" : "label"] || "Juli";
      const b = PROCUREMENT_ACADEMIC_MONTHS[end]?.[short ? "short" : "label"] || "Juni";
      return start === end ? a : `${a} → ${b}`;
    }

    function getAnnualMonthIndex(monthIndex, level) {
      return isYayasanReportLevel(level) ? monthIndex : getAcademicMonthIndex(monthIndex);
    }

    function itemMatchesAnnualMonthRange(item, start, end, level) {
      const parsed = getReportMonthFromTimeline(item);
      if (!parsed || !Number.isFinite(parsed.month)) return false;
      const index = getAnnualMonthIndex(parsed.month, level);
      return index !== null && index >= start && index <= end;
    }

    function populateAnnualMonthOptions() {
      const level = document.getElementById("annualFilterLevel")?.value || "";
      const months = isYayasanReportLevel(level)
        ? ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"]
        : ["Juli","Agustus","September","Oktober","November","Desember","Januari","Februari","Maret","April","Mei","Juni"];
      [["annualFilterMonthStart",0],["annualFilterMonthEnd",11]].forEach(([id, fallback]) => {
        const el = document.getElementById(id);
        if (!el) return;
        const previous = Number(el.value);
        el.innerHTML = "";
        months.forEach((month, index) => {
          const option = document.createElement("option");
          option.value = String(index);
          option.textContent = month;
          el.appendChild(option);
        });
        el.value = Number.isInteger(previous) && previous >= 0 && previous < 12 ? String(previous) : String(fallback);
        el.disabled = !level;
      });
    }

    function populateAnnualDimensionOptions() {
      const level = document.getElementById("annualFilterLevel")?.value || "";
      const bidangSelect = document.getElementById("annualFilterBidang");
      const bagianSelect = document.getElementById("annualFilterBagian");
      const oldBidang = bidangSelect?.value || "";
      const oldBagian = bagianSelect?.value || "";
      const rows = (Array.isArray(rawData) ? rawData : []).filter(item =>
        level && annualYear(item.LEVEL).toUpperCase() === level.toUpperCase());
      const bidangList = [...new Set(rows.map(item => annualYear(item.BIDANG)).filter(Boolean))]
        .sort((a,b) => a.localeCompare(b, "id"));
      if (bidangSelect) {
        bidangSelect.innerHTML = '<option value="">Semua Bidang</option>';
        bidangList.forEach(value => { const option=document.createElement("option"); option.value=value; option.textContent=value; bidangSelect.appendChild(option); });
        if (bidangList.includes(oldBidang)) bidangSelect.value = oldBidang;
        bidangSelect.disabled = !level;
      }
      const selectedBidang = bidangSelect?.value || "";
      const bagianRows = rows.filter(item => !selectedBidang || annualYear(item.BIDANG) === selectedBidang);
      const bagianList = [...new Set(bagianRows.map(item => annualYear(item.BAGIAN)).filter(Boolean))]
        .sort((a,b) => a.localeCompare(b, "id"));
      if (bagianSelect) {
        bagianSelect.innerHTML = '<option value="">Semua Bagian</option>';
        bagianList.forEach(value => { const option=document.createElement("option"); option.value=value; option.textContent=value; bagianSelect.appendChild(option); });
        if (bagianList.includes(oldBagian)) bagianSelect.value = oldBagian;
        bagianSelect.disabled = !level;
      }
    }

    function updateAnnualFilterSummary() {
      const el = document.getElementById("annualFilterSummary");
      if (!el) return;
      const range = getAcademicMonthRange("annualFilterMonthStart","annualFilterMonthEnd");
      const startYear = document.getElementById("annualFilterStart")?.value || "";
      const endYear = document.getElementById("annualFilterEnd")?.value || "";
      const level = document.getElementById("annualFilterLevel")?.value || "";
      const bidang = document.getElementById("annualFilterBidang")?.value || "";
      const bagian = document.getElementById("annualFilterBagian")?.value || "";
      const monthLabels = isYayasanReportLevel(level)
        ? ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"]
        : ["Juli","Agustus","September","Oktober","November","Desember","Januari","Februari","Maret","April","Mei","Juni"];
      const monthText = `${monthLabels[range.start] || "—"} → ${monthLabels[range.end] || "—"}`;
      const yearText = startYear && endYear
        ? (startYear === endYear ? startYear : `${startYear} → ${endYear}`)
        : startYear || endYear || "Semua periode tahun";
      el.innerHTML = `<i class="fa-solid fa-filter"></i> Bulan: ${monthText} • Tahun: ${yearText} • Level: ${level || "Wajib dipilih"} • Bidang: ${bidang || "Semua"} • Bagian: ${bagian || "Semua"}`;
    }

    function annualNum(v) {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    }

    function annualRp(v) {
      return "Rp " + Math.round(annualNum(v)).toLocaleString("id-ID");
    }

    function annualPct(v) {
      return annualNum(v).toLocaleString("id-ID", {minimumFractionDigits:0, maximumFractionDigits:1}) + "%";
    }

    function annualYear(v) {
      return String(v ?? "").trim();
    }

    function printAnnualComparisonReport() {
      const page = document.getElementById("laporanTahunan");
      const printable = document.getElementById("annualPrintArea");
      if (!page || !printable) return;
      if (!page.classList.contains("active")) {
        if (typeof showPage === "function") showPage("laporanTahunan");
      }
      document.body.classList.add("annual-print-mode");
      // Tunggu layout cetak dan proses render canvas grafik selesai.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTimeout(() => {
            window.focus();
            window.print();
          }, 350);
        });
      });
    }

    window.addEventListener("afterprint", () => {
      document.body.classList.remove("annual-print-mode");
    });

    function annualDestroyChart(chart) {
      if (chart && typeof chart.destroy === "function") chart.destroy();
    }

    function populateAnnualYearOptions() {
      const level = document.getElementById("annualFilterLevel")?.value || "";
      const rows = (Array.isArray(rawData) ? rawData : []).filter(item =>
        level && annualYear(item.LEVEL).toUpperCase() === level.toUpperCase());
      const years = [...new Set(rows.map(item => annualYear(item.PERIODE_THN)).filter(Boolean))]
        .sort((a,b) => a.localeCompare(b, "id", {numeric:true}));
      ["annualFilterStart","annualFilterEnd"].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const old = el.value;
        el.innerHTML = '<option value="">Semua Periode</option>';
        years.forEach(y => {
          const option = document.createElement("option");
          option.value = y; option.textContent = y; el.appendChild(option);
        });
        if (years.includes(old)) el.value = old;
        el.disabled = !level;
      });
    }

    function getAnnualRows() {
      const selectedLevel = document.getElementById("annualFilterLevel")?.value || "";
      if (!selectedLevel) return [];
      const start = document.getElementById("annualFilterStart")?.value || "";
      const end = document.getElementById("annualFilterEnd")?.value || "";
      const bidang = document.getElementById("annualFilterBidang")?.value || "";
      const bagian = document.getElementById("annualFilterBagian")?.value || "";
      const allData = (Array.isArray(rawData) ? rawData : []).filter(item =>
        annualYear(item.LEVEL).toUpperCase() === selectedLevel.toUpperCase() &&
        (!bidang || annualYear(item.BIDANG) === bidang) &&
        (!bagian || annualYear(item.BAGIAN) === bagian));
      const years = [...new Set(allData.map(item => annualYear(item.PERIODE_THN)).filter(Boolean))]
        .sort((a,b) => a.localeCompare(b, "id", {numeric:true}));
      const startIdx = start ? years.indexOf(start) : 0;
      const endIdx = end ? years.indexOf(end) : years.length - 1;
      const lo = Math.min(startIdx < 0 ? 0 : startIdx, endIdx < 0 ? years.length - 1 : endIdx);
      const hi = Math.max(startIdx < 0 ? 0 : startIdx, endIdx < 0 ? 0 : endIdx);
      const selectedYears = years.slice(lo, hi + 1);
      const monthRange = getAcademicMonthRange("annualFilterMonthStart","annualFilterMonthEnd");
      const map = {};
      selectedYears.forEach(year => map[year] = {year,count:0,anggaran:0,diajukan:0,realisasi:0,efisiensi:0});
      allData.forEach(item => {
        const year = annualYear(item.PERIODE_THN);
        if (!map[year] || !itemMatchesAnnualMonthRange(item, monthRange.start, monthRange.end, selectedLevel)) return;
        const a = annualNum(item.NOMINAL_ANGGARAN), d = annualNum(item.NOMINAL_DIAJUKAN), r = annualNum(item.REALISASI);
        const e = (item.EFISIENSI === "" || item.EFISIENSI == null) ? (a-r) : annualNum(item.EFISIENSI);
        map[year].count++; map[year].anggaran += a; map[year].diajukan += d; map[year].realisasi += r; map[year].efisiensi += e;
      });
      return selectedYears.map(year => map[year]);
    }

    // ANNUAL CHART VISUAL ENGINE
    // 3D BAR + SMALL VALUE LABEL + GLOSSY NEON STYLE
    // =====================================================
    function annualBarGradient(context, topColor, bottomColor) {
      const chart = context.chart;
      const area = chart.chartArea;
      if (!area) return topColor;
      const bar = context.raw != null && context.element ? context.element : null;
      const y = bar && Number.isFinite(bar.y) ? bar.y : area.top;
      const base = bar && Number.isFinite(bar.base) ? bar.base : area.bottom;
      const g = chart.ctx.createLinearGradient(0, y, 0, base);
      g.addColorStop(0, topColor);
      g.addColorStop(.28, topColor);
      g.addColorStop(.72, bottomColor);
      g.addColorStop(1, bottomColor);
      return g;
    }

    const annualVisualPlugin = {
      id: "annualVisualPlugin",

      beforeDatasetsDraw(chart) {
        if (!chart) return;
        const {ctx, chartArea} = chart;
        if (!chartArea) return;

        // Glossy floor/platform — seperti alas 3D pada screenshot referensi.
        if (chart.config.type === "bar") {
          const left = chartArea.left + 4;
          const right = chartArea.right - 4;
          const y = chartArea.bottom - 1;
          const h = 24;
          ctx.save();
          ctx.shadowColor = "rgba(0,180,255,.38)";
          ctx.shadowBlur = 18;
          const g = ctx.createLinearGradient(0, y-h, 0, y+h);
          g.addColorStop(0, "rgba(18,77,145,.72)");
          g.addColorStop(.45, "rgba(8,42,91,.82)");
          g.addColorStop(1, "rgba(4,20,48,.98)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.roundRect(left, y-8, right-left, h, 14);
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = "rgba(48,153,255,.42)";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }

        if (chart.config.type !== "bar") return;

        chart.data.datasets.forEach((dataset, datasetIndex) => {
          const meta = chart.getDatasetMeta(datasetIndex);
          if (!meta || meta.hidden) return;
          const color = dataset._annualColor || "#26C9E8";

          meta.data.forEach((bar, barIndex) => {
            if (!bar) return;
            const p = bar.getProps(["x","y","base","width"], true);
            if (![p.x,p.y,p.base,p.width].every(Number.isFinite) || p.base <= p.y) return;

            // Efisiensi memakai model STACKED-LAYER 3D seperti referensi: 
            // beberapa lempeng bertumpuk dengan top-face dan sisi kanan, bukan
            // satu balok tinggi biasa. Nilai dan tinggi tetap berasal dari data.
            if (dataset._stackedSlabs) {
              const raw = Math.max(0, annualNum(dataset.data[barIndex]));
              const maxValue = Math.max(...dataset.data.map(v => annualNum(v)), 1);
              const slabCount = Math.max(3, Math.min(9, Math.round((raw / maxValue) * 9)));
              const totalH = p.base - p.y;
              const gap = Math.min(7, Math.max(3, totalH * 0.025));
              const slabH = Math.max(13, Math.min(25, (totalH - gap * (slabCount - 1)) / slabCount));
              const depthX = Math.max(14, Math.min(22, p.width * .14));
              const depthY = Math.max(8, Math.min(13, p.width * .085));
              const left = p.x - p.width / 2;
              const right = p.x + p.width / 2;

              ctx.save();
              ctx.shadowColor = color;
              ctx.shadowBlur = 18;
              ctx.globalAlpha = .24;
              ctx.fillStyle = color;
              ctx.beginPath();
              ctx.roundRect(left - 2, p.y + 5, p.width + depthX + 4, totalH, 12);
              ctx.fill();
              ctx.shadowBlur = 0;

              for (let i = 0; i < slabCount; i++) {
                const yBottom = p.base - i * (slabH + gap);
                const yTop = yBottom - slabH;
                const g = ctx.createLinearGradient(0, yTop, 0, yBottom);
                g.addColorStop(0, lightenColor(color, .52));
                g.addColorStop(.46, lightenColor(color, .18));
                g.addColorStop(1, darkenColor(color, .10));

                // Main slab face
                ctx.globalAlpha = 1;
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.roundRect(left, yTop, p.width, slabH, 5);
                ctx.fill();

                // Right 3D face
                ctx.beginPath();
                ctx.moveTo(right, yTop + 1);
                ctx.lineTo(right + depthX, yTop - depthY + 1);
                ctx.lineTo(right + depthX, yBottom - depthY);
                ctx.lineTo(right, yBottom);
                ctx.closePath();
                ctx.fillStyle = darkenColor(color, .42);
                ctx.fill();

                // Top face
                ctx.beginPath();
                ctx.moveTo(left, yTop + 1);
                ctx.lineTo(left + depthX, yTop - depthY);
                ctx.lineTo(right + depthX, yTop - depthY);
                ctx.lineTo(right, yTop + 1);
                ctx.closePath();
                ctx.fillStyle = lightenColor(color, .66);
                ctx.fill();
                ctx.strokeStyle = "rgba(255,255,255,.56)";
                ctx.lineWidth = 1;
                ctx.stroke();

                // Bright lower edge separates the stacked layers.
                ctx.strokeStyle = "rgba(255,255,255,.22)";
                ctx.beginPath();
                ctx.moveTo(left + 1, yBottom);
                ctx.lineTo(right - 1, yBottom);
                ctx.stroke();
              }

              // Floor reflection beneath the stack.
              ctx.globalAlpha = .18;
              ctx.fillStyle = color;
              ctx.beginPath();
              ctx.ellipse(p.x + depthX * .3, p.base + 8, p.width * .43, 9, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
              return;
            }

            const depthX = Math.max(13, Math.min(22, p.width * .16));
            const depthY = Math.max(8, Math.min(13, p.width * .095));
            const left = p.x - p.width / 2;
            const right = p.x + p.width / 2;

            ctx.save();
            ctx.shadowColor = color;
            ctx.shadowBlur = 18;
            ctx.globalAlpha = .38;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.roundRect(left-1, p.y+2, p.width+2, Math.max(1,p.base-p.y), 10);
            ctx.fill();

            // Right face
            ctx.globalAlpha = .86;
            ctx.shadowBlur = 0;
            ctx.beginPath();
            ctx.moveTo(right, p.y+2);
            ctx.lineTo(right+depthX, p.y-depthY+2);
            ctx.lineTo(right+depthX, p.base-depthY);
            ctx.lineTo(right, p.base);
            ctx.closePath();
            ctx.fillStyle = darkenColor(color,.46);
            ctx.fill();

            // Top face
            ctx.globalAlpha = 1;
            ctx.beginPath();
            ctx.moveTo(left, p.y+1);
            ctx.lineTo(left+depthX, p.y-depthY);
            ctx.lineTo(right+depthX, p.y-depthY);
            ctx.lineTo(right, p.y+1);
            ctx.closePath();
            ctx.fillStyle = lightenColor(color,.48);
            ctx.fill();
            ctx.strokeStyle = "rgba(255,255,255,.72)";
            ctx.lineWidth = 1.2;
            ctx.stroke();

            // Bright vertical edges
            ctx.strokeStyle = color;
            ctx.shadowColor = color;
            ctx.shadowBlur = 9;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(left+.5,p.y+4); ctx.lineTo(left+.5,p.base-2);
            ctx.moveTo(right-.5,p.y+4); ctx.lineTo(right-.5,p.base-2);
            ctx.stroke();
            ctx.restore();
          });
        });
      },

      afterDatasetsDraw(chart) {
        if (!chart) return;
        const {ctx} = chart;

        // Draw one label pill. `targetY` is the actual bar top; `pillY` is the
        // collision-resolved position. A thin connector is drawn when the label
        // has been moved upward, so the relationship with the bar stays obvious.
        const drawPill = (textValue, x, targetY, pillY, color) => {
          const font = "900 13px Plus Jakarta Sans, Arial, sans-serif";
          ctx.save();
          ctx.font = font;

          const padX = 10;
          const h = 26;
          const w = Math.max(34, ctx.measureText(textValue).width + padX * 2);
          const bx = x - w / 2;
          const by = Math.max(3, pillY - h - 5);
          const pointerY = by + h + 6;

          // Connector only when collision handling moved the label away from bar.
          if (Math.abs(pointerY - targetY) > 9) {
            ctx.strokeStyle = color;
            ctx.globalAlpha = .55;
            ctx.lineWidth = 1;
            ctx.setLineDash([2,2]);
            ctx.beginPath();
            ctx.moveTo(x, pointerY);
            ctx.lineTo(x, targetY - 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          ctx.shadowColor = color;
          ctx.shadowBlur = 11;
          ctx.globalAlpha = .95;
          ctx.fillStyle = "rgba(7,22,48,.97)";
          ctx.beginPath();
          ctx.roundRect(bx, by, w, h, 10);
          ctx.fill();

          ctx.shadowBlur = 0;
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.stroke();

          // Small pointer under the pill.
          ctx.beginPath();
          ctx.moveTo(x - 4, by + h);
          ctx.lineTo(x, by + h + 6);
          ctx.lineTo(x + 4, by + h);
          ctx.closePath();
          ctx.fillStyle = color;
          ctx.globalAlpha = .88;
          ctx.fill();

          ctx.globalAlpha = 1;
          ctx.fillStyle = "#f8fafc";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(textValue, x, by + h / 2 + .3);
          ctx.restore();
        };

        // Bar value labels — automatic anti-collision engine.
        // It first measures every label, then moves only labels that overlap
        // vertically/horizontally. Bars themselves are never moved.
        if (chart.config.type === "bar") {
          const labelsToDraw = [];

          chart.data.datasets.forEach((dataset, datasetIndex) => {
            const meta = chart.getDatasetMeta(datasetIndex);
            if (!meta || meta.hidden) return;
            const color = dataset._annualColor || "#26C9E8";

            meta.data.forEach((bar, index) => {
              if (!bar) return;
              const p = bar.getProps(["x","y","base"], true);
              if (![p.x,p.y,p.base].every(Number.isFinite) || p.base <= p.y) return;

              const raw = annualNum(dataset.data[index]);
              const valueText = dataset._annualFormat ? dataset._annualFormat(raw) : annualRp(raw);

              ctx.save();
              ctx.font = "900 13px Plus Jakarta Sans, Arial, sans-serif";
              const width = Math.max(42, ctx.measureText(valueText).width + 20);
              ctx.restore();

              // Initial horizontal separation. Keep the two labels apart even
              // when their bar heights are almost identical. The collision engine
              // below can move them further when necessary.
              const xOffset = datasetIndex === 0 ? -26 : datasetIndex === 1 ? 26 : 0;
              // Start at the bar top; vertical movement is only used as a fallback.
              const yOffset = 0;

              labelsToDraw.push({
                text:valueText,
                x:p.x + xOffset,
                targetY:p.y - yOffset,
                pillY:p.y - yOffset,
                width,
                height:26,
                color,
                datasetIndex,
                index
              });
            });
          });

          const gapX = 8;
          const gapY = 7;
          const minPillY = chart.chartArea.top + 24;
          const minX = chart.chartArea.left + 4;
          const maxX = chart.chartArea.right - 4;

          // True anti-collision solver:
          // 1) separate labels horizontally first;
          // 2) if horizontal space is insufficient, stack them vertically;
          // 3) repeat until no pair overlaps.
          // The bars themselves are NEVER moved.
          const overlaps = (a,b) => {
            const xOverlap = Math.abs(a.x - b.x) < (a.width + b.width) / 2 + gapX;
            const yOverlap = Math.abs(a.pillY - b.pillY) < a.height + gapY;
            return xOverlap && yOverlap;
          };

          for (let pass = 0; pass < 14; pass++) {
            let changed = false;
            for (let i = 0; i < labelsToDraw.length; i++) {
              for (let j = i + 1; j < labelsToDraw.length; j++) {
                const a = labelsToDraw[i];
                const b = labelsToDraw[j];
                if (!overlaps(a,b)) continue;

                // Prefer horizontal separation. This is especially important
                // for Anggaran vs Realisasi in the same year.
                const needX = (a.width + b.width) / 2 + gapX - Math.abs(a.x - b.x);
                const direction = b.x >= a.x ? 1 : -1;
                const shift = Math.max(needX / 2, 10);

                let ax = a.x - direction * shift;
                let bx = b.x + direction * shift;
                ax = Math.max(minX + a.width/2, Math.min(maxX - a.width/2, ax));
                bx = Math.max(minX + b.width/2, Math.min(maxX - b.width/2, bx));

                a.x = ax;
                b.x = bx;
                changed = true;

                // If the pair still overlaps because the chart is narrow,
                // stack the lower-priority label above the other one.
                if (overlaps(a,b)) {
                  const move = (b.datasetIndex >= a.datasetIndex) ? b : a;
                  const other = move === b ? a : b;
                  move.pillY = Math.max(minPillY, other.pillY - move.height - gapY);
                }
              }
            }
            if (!changed) break;
          }

          labelsToDraw.forEach(item => {
            item.pillY = Math.max(minPillY, item.pillY);
          });

          labelsToDraw.forEach(item => {
            drawPill(item.text, item.x, item.targetY, item.pillY, item.color);
          });
        }

        // Neon glow for the trend line.
        if (chart.config.type === "line") {
          chart.data.datasets.forEach((dataset, datasetIndex) => {
            const meta = chart.getDatasetMeta(datasetIndex);
            if (!meta || meta.hidden || !meta.data.length) return;
            ctx.save();
            ctx.beginPath();
            meta.data.forEach((point,i)=>{
              const p=point.getProps(["x","y"],true);
              if(i===0) ctx.moveTo(p.x,p.y); else ctx.lineTo(p.x,p.y);
            });
            ctx.strokeStyle = dataset._annualColor || "#D85CFF";
            ctx.lineWidth = 5;
            ctx.globalAlpha = .28;
            ctx.shadowColor = dataset._annualColor || "#D85CFF";
            ctx.shadowBlur = 16;
            ctx.stroke();
            ctx.restore();
          });
        }

        // Line-chart point labels — always visible + anti-collision.
        if (chart.config.type === "line") {
          const lineLabels = [];

          chart.data.datasets.forEach((dataset, datasetIndex) => {
            const meta = chart.getDatasetMeta(datasetIndex);
            if (!meta || meta.hidden) return;
            const color = dataset._annualColor || "#D85CFF";

            meta.data.forEach((point, index) => {
              if (!point) return;
              const p = point.getProps(["x","y"], true);
              if (![p.x,p.y].every(Number.isFinite)) return;

              const raw = annualNum(dataset.data[index]);
              const text = raw.toLocaleString("id-ID", {maximumFractionDigits:0}) + "%";

              ctx.save();
              ctx.font = "900 13px Plus Jakarta Sans, Arial, sans-serif";
              const width = Math.max(46, ctx.measureText(text).width + 20);
              ctx.restore();

              lineLabels.push({
                text,
                x:p.x,
                targetY:p.y,
                pillY:p.y - 2,
                width,
                height:26,
                color,
                datasetIndex,
                index
              });
            });
          });

          const gapX = 8;
          const gapY = 7;
          const minPillY = chart.chartArea.top + 24;
          const minX = chart.chartArea.left + 4;
          const maxX = chart.chartArea.right - 4;

          const overlapsLine = (a,b) => {
            const xOverlap = Math.abs(a.x - b.x) < (a.width + b.width) / 2 + gapX;
            const yOverlap = Math.abs(a.pillY - b.pillY) < a.height + gapY;
            return xOverlap && yOverlap;
          };

          // Keep every percentage label visible. Move horizontally first,
          // then vertically if the chart is too narrow.
          for (let pass = 0; pass < 16; pass++) {
            let changed = false;

            for (let i = 0; i < lineLabels.length; i++) {
              for (let j = i + 1; j < lineLabels.length; j++) {
                const a = lineLabels[i];
                const b = lineLabels[j];
                if (!overlapsLine(a,b)) continue;

                const needX = (a.width + b.width) / 2 + gapX - Math.abs(a.x - b.x);
                const direction = b.x >= a.x ? 1 : -1;
                const shift = Math.max(needX / 2, 8);

                let ax = a.x - direction * shift;
                let bx = b.x + direction * shift;
                ax = Math.max(minX + a.width/2, Math.min(maxX - a.width/2, ax));
                bx = Math.max(minX + b.width/2, Math.min(maxX - b.width/2, bx));

                a.x = ax;
                b.x = bx;
                changed = true;

                if (overlapsLine(a,b)) {
                  // Move the later point upward.
                  const move = b;
                  const other = a;
                  move.pillY = Math.max(minPillY, other.pillY - move.height - gapY);
                }
              }
            }

            if (!changed) break;
          }

          lineLabels.forEach(item => {
            item.pillY = Math.max(minPillY, item.pillY);
            drawPill(item.text, item.x, item.targetY, item.pillY, item.color);
          });
        }
      }
    };

    function annualChartOptions({currency=true, percentage=false, volume=false} = {}) {
      const options = {
        responsive:true,
        maintainAspectRatio:false,
        animation:{duration:450},
        layout:{padding:{top:26,right:10,bottom:2,left:2}},
        plugins:{
          legend:{display:false},
          tooltip:{
            backgroundColor:"rgba(4,15,34,.96)",
            titleColor:"#fff",
            bodyColor:"#dbeafe",
            borderColor:"rgba(25,199,255,.35)",
            borderWidth:1,
            padding:9,
            displayColors:true
          }
        },
        scales:{
          x:{
            offset:true,
            ticks:{
              color:"#dbeafe",
              font:{family:"Plus Jakarta Sans",size:13,weight:"900"},
              padding:10
            },
            grid:{display:false},
            border:{display:false}
          },
          y:{
            beginAtZero:true,
            suggestedMax: undefined,
            ticks:{
              color:"#b9c8dc",
              font:{family:"Plus Jakarta Sans",size:12,weight:"800"},
              padding:7,
              callback:(v)=> volume ? Number(v).toLocaleString("id-ID") : annualRp(v)
            },
            grid:{color:"rgba(61,123,180,.16)",drawTicks:false},
            border:{display:false}
          }
        }
      };

      if (percentage) {
        options.scales.y.max = 100;
        options.scales.y.ticks.callback = v => v + "%";
      }

      return options;
    }

    function renderAnnualReport() {
      updateAnnualFilterSummary();
      const selectedLevel = document.getElementById("annualFilterLevel")?.value || "";
      const rows = getAnnualRows();
      const count = rows.reduce((s,r)=>s+r.count,0);
      const anggaran = rows.reduce((s,r)=>s+r.anggaran,0);
      const diajukan = rows.reduce((s,r)=>s+r.diajukan,0);
      const realisasi = rows.reduce((s,r)=>s+r.realisasi,0);
      const efisiensi = rows.reduce((s,r)=>s+r.efisiensi,0);
      const pctR = anggaran ? realisasi/anggaran*100 : 0;
      const pctE = anggaran ? efisiensi/anggaran*100 : 0;

      const set=(id,val)=>{const el=document.getElementById(id);if(el)el.textContent=val;};
      set("annualKpiCount", count.toLocaleString("id-ID"));
      set("annualKpiAnggaran", annualRp(anggaran));
      set("annualKpiDiajukan", annualRp(diajukan));
      set("annualKpiRealisasi", annualRp(realisasi));
      set("annualKpiRealisasiNote", annualPct(pctR)+" dari anggaran");
      set("annualKpiEfisiensi", annualRp(efisiensi));
      set("annualKpiEfisiensiNote", annualPct(pctE)+" dari anggaran");

      const tbody=document.getElementById("annualComparisonBody");
      if(tbody){
        tbody.innerHTML = rows.length
          ? rows.map(r=>`<tr><td>${r.year}</td><td>${r.count.toLocaleString("id-ID")}</td><td>${annualRp(r.anggaran)}</td><td>${annualRp(r.diajukan)}</td><td>${annualRp(r.realisasi)}</td><td>${annualRp(r.efisiensi)}</td><td>${annualPct(r.anggaran ? r.realisasi/r.anggaran*100 : 0)}</td><td>${annualPct(r.anggaran ? r.efisiensi/r.anggaran*100 : 0)}</td></tr>`).join("")
          : `<tr><td colspan="8"><div class="annual-empty">${selectedLevel ? "Belum ada data sesuai filter yang dipilih." : "Pilih Level terlebih dahulu agar data Yayasan atau Direktorat Pendidikan ditampilkan sesuai periodenya."}</div></td></tr>`;
      }

      updateAnnualAnalysis(rows);

      annualDestroyChart(annualBudgetChart);
      annualDestroyChart(annualRealizationChart);
      annualDestroyChart(annualEfficiencyChart);
      annualDestroyChart(annualVolumeChart);

      const labels = rows.map(r=>r.year);

      // MAIN: ANGGARAN vs REALISASI — grouped columns untuk perbandingan langsung antarperiode
      const b=document.getElementById("annualBudgetChart");
      if(b && typeof Chart !== "undefined") {
        annualBudgetChart=new Chart(b,{
          type:"bar",
          plugins:[annualVisualPlugin],
          data:{
            labels,
            datasets:[
              {
                label:"Anggaran",
                data:rows.map(r=>r.anggaran),
                backgroundColor:"rgba(0,0,0,0)",
                borderColor:"rgba(0,0,0,0)",
                borderWidth:0,
                borderRadius:10,
                borderSkipped:false,
                barPercentage:.78,
                categoryPercentage:.70,
                _annualColor:"#26C9E8",
                _annualFormat:annualRp
              },
              {
                label:"Realisasi",
                data:rows.map(r=>r.realisasi),
                backgroundColor:"rgba(0,0,0,0)",
                borderColor:"rgba(0,0,0,0)",
                borderWidth:0,
                borderRadius:10,
                borderSkipped:false,
                barPercentage:.78,
                categoryPercentage:.70,
                _annualColor:"#00e6b8",
                _annualFormat:annualRp
              }
            ]
          },
          options:annualChartOptions({currency:true})
        });
      }

      // TREND: % REALISASI — smooth spline area, ideal untuk membaca perubahan persentase antarperiode
      const rr=document.getElementById("annualRealizationChart");
      if(rr && typeof Chart !== "undefined") {
        annualRealizationChart=new Chart(rr,{
          type:"line",
          plugins:[annualVisualPlugin],
          data:{
            labels,
            datasets:[{
              label:"% Realisasi",
              data:rows.map(r=>r.anggaran ? r.realisasi/r.anggaran*100 : 0),
              borderColor:"#D85CFF",
              backgroundColor:"rgba(255,60,172,.20)",
              fill:true,
              tension:.42,
              cubicInterpolationMode:"monotone",
              spanGaps:true,
              pointRadius:4,
              pointHoverRadius:7,
              pointBackgroundColor:"#D85CFF",
              pointBorderColor:"#ffd2ef",
              pointBorderWidth:2,
              _annualColor:"#D85CFF"
            }]
          },
          options:{
            ...annualChartOptions({percentage:true}),
            layout:{padding:{top:30,right:10,bottom:2,left:2}},
            scales:{
              x:{
                offset:true,
                ticks:{color:"#dbeafe",font:{family:"Plus Jakarta Sans",size:13,weight:"900"},padding:10},
                grid:{color:"rgba(148,163,184,.08)"},
                border:{display:false}
              },
              y:{
                beginAtZero:true,
                max:100,
                ticks:{color:"#b9c8dc",font:{family:"Plus Jakarta Sans",size:12,weight:"800"},padding:7,callback:v=>v+"%"},
                grid:{color:"rgba(148,163,184,.12)",drawTicks:false},
                border:{display:false}
              }
            }
          }
        });
      }

      // EFFICIENCY — column chart untuk membandingkan efisiensi antarperiode
      const e=document.getElementById("annualEfficiencyChart");
      if(e && typeof Chart !== "undefined") {
        annualEfficiencyChart=new Chart(e,{
          type:"bar",
          plugins:[annualVisualPlugin],
          data:{
            labels,
            datasets:[{
              label:"Efisiensi",
              data:rows.map(r=>r.efisiensi),
              backgroundColor:(ctx)=>annualBarGradient(ctx,"#c48cff","#6528e8"),
              borderColor:"#d7b8ff",
              borderWidth:1,
              borderRadius:11,
              borderSkipped:false,
              barPercentage:.62,
              categoryPercentage:.72,
              // Custom 3D stacked-layer rendering to match the reference image.
              backgroundColor:"rgba(0,0,0,0)",
              borderColor:"rgba(0,0,0,0)",
              _stackedSlabs:true,
              _annualColor:"#7B61FF",
              _annualFormat:annualRp
            }]
          },
          options:annualChartOptions({currency:true})
        });
      }

      // VOLUME — column chart untuk membandingkan jumlah transaksi per periode
      const v=document.getElementById("annualVolumeChart");
      if(v && typeof Chart !== "undefined") {
        annualVolumeChart=new Chart(v,{
          type:"bar",
          plugins:[annualVisualPlugin],
          data:{
            labels,
            datasets:[{
              label:"Jumlah Pengadaan",
              data:rows.map(r=>r.count),
              backgroundColor:(ctx)=>annualBarGradient(ctx,"#ffe27a","#ff8a12"),
              borderColor:"#ffd978",
              borderWidth:1,
              borderRadius:11,
              borderSkipped:false,
              barPercentage:.60,
              categoryPercentage:.72,
              _annualColor:"#ffad33",
              _annualFormat:(value)=>Number(value).toLocaleString("id-ID")
            }]
          },
          options:annualChartOptions({currency:false,volume:true})
        });
      }
    }

    function annualGrowthPercent(first, last) {
      const a = Number(first) || 0;
      const b = Number(last) || 0;
      if (a === 0) return b === 0 ? 0 : null;
      return ((b - a) / Math.abs(a)) * 100;
    }

    function annualGrowthText(first, last, label) {
      const g = annualGrowthPercent(first, last);
      if (g === null) return `${label} meningkat dari basis awal 0 menjadi ${annualRp(last)}.`;
      if (Math.abs(g) < 0.05) return `${label} relatif stabil antara ${first.year || "periode awal"} dan ${last.year || "periode akhir"}.`;
      return `${label} ${g > 0 ? "meningkat" : "menurun"} ${Math.abs(g).toLocaleString("id-ID", {maximumFractionDigits:1})}% dari ${first.year || "periode awal"} ke ${last.year || "periode akhir"}.`;
    }

    function updateAnnualAnalysis(rows) {
      const set = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
      if (!rows || !rows.length) {
        [
          "annualAnalysisRealizationText","annualAnalysisEfficiencyText","annualAnalysisBestYearText","annualAnalysisVolumeText",
          "annualInsightBudget","annualInsightRealization","annualInsightSubmission","annualInsightEfficiency"
        ].forEach(id => set(id, "Belum ada data untuk dianalisis."));
        set("annualAnalysisRealization", "0%");
        set("annualAnalysisEfficiency", "0%");
        set("annualAnalysisBestYear", "—");
        set("annualAnalysisVolumeYear", "—");
        set("annualAnalysisConclusion", "Pilih periode dan tampilkan data untuk memperoleh kesimpulan otomatis.");
        return;
      }

      const totalA = rows.reduce((s,r)=>s+r.anggaran,0);
      const totalR = rows.reduce((s,r)=>s+r.realisasi,0);
      const totalD = rows.reduce((s,r)=>s+r.diajukan,0);
      const totalE = rows.reduce((s,r)=>s+r.efisiensi,0);
      const pctR = totalA ? totalR/totalA*100 : 0;
      const pctE = totalA ? totalE/totalA*100 : 0;
      const pctD = totalA ? totalD/totalA*100 : 0;
      const bestR = rows.reduce((best,r)=> (r.anggaran && (!best || (r.realisasi/r.anggaran) > (best.realisasi/best.anggaran))) ? r : best, null);
      const bestV = rows.reduce((best,r)=> (!best || r.count > best.count) ? r : best, null);
      const first = rows[0];
      const last = rows[rows.length-1];

      set("annualAnalysisRealization", annualPct(pctR));
      set("annualAnalysisEfficiency", annualPct(pctE));
      set("annualAnalysisBestYear", bestR ? bestR.year : "—");
      set("annualAnalysisVolumeYear", bestV ? bestV.year : "—");
      set("annualAnalysisRealizationText", `Realisasi ${annualRp(totalR)} dari total anggaran ${annualRp(totalA)}.`);
      set("annualAnalysisEfficiencyText", `Efisiensi tercatat ${annualRp(totalE)} atau ${annualPct(pctE)} dari anggaran.`);
      set("annualAnalysisBestYearText", bestR ? `Tingkat realisasi ${annualPct(bestR.anggaran ? bestR.realisasi/bestR.anggaran*100 : 0)} dengan realisasi ${annualRp(bestR.realisasi)}.` : "Tidak dapat dihitung.");
      set("annualAnalysisVolumeText", bestV ? `${bestV.count.toLocaleString("id-ID")} transaksi pada tahun tersebut.` : "Tidak ada transaksi.");

      set("annualInsightBudget", annualGrowthText(first,last,"Total anggaran"));
      set("annualInsightRealization", annualGrowthText(first,last,"Total realisasi"));
      set("annualInsightSubmission", `Total pengajuan ${annualRp(totalD)}, setara ${annualPct(pctD)} dari total anggaran pada periode terpilih.`);
      set("annualInsightEfficiency", `Efisiensi ${annualRp(totalE)} atau ${annualPct(pctE)} dari anggaran. ${pctE >= 10 ? "Nilai efisiensi relatif signifikan terhadap total anggaran." : "Nilai efisiensi relatif kecil terhadap total anggaran."}`);

      const statusR = pctR >= 90 ? "sangat tinggi" : pctR >= 75 ? "baik" : pctR >= 50 ? "moderat" : "masih rendah";
      const trendBudget = annualGrowthPercent(first.anggaran,last.anggaran);
      const trendReal = annualGrowthPercent(first.realisasi,last.realisasi);
      const trendVolume = annualGrowthPercent(first.count,last.count);
      const trendSummary = [
        `Tingkat realisasi periode terpilih berada pada ${annualPct(pctR)} dan dikategorikan ${statusR}.`,
        `Anggaran ${trendBudget === null ? "berawal dari nol" : (trendBudget >= 0 ? "meningkat" : "menurun")} dari ${first.year} ke ${last.year}, sedangkan realisasi ${trendReal === null ? "berawal dari nol" : (trendReal >= 0 ? "meningkat" : "menurun")} pada rentang yang sama.`,
        `Volume transaksi ${trendVolume === null ? "berawal dari nol" : (trendVolume >= 0 ? "bertambah" : "berkurang")} dari ${first.year} ke ${last.year}.`,
        `Tahun dengan tingkat realisasi tertinggi adalah ${bestR ? bestR.year : "belum dapat ditentukan"}; volume transaksi tertinggi terjadi pada ${bestV ? bestV.year : "belum dapat ditentukan"}.`
      ];
      set("annualAnalysisConclusion", trendSummary.join(" "));
    }

    function resetAnnualReport() {
      const a=document.getElementById("annualFilterStart"), b=document.getElementById("annualFilterEnd");
      const ms=document.getElementById("annualFilterMonthStart"), me=document.getElementById("annualFilterMonthEnd");
      if(a)a.value=""; if(b)b.value="";
      const level=document.getElementById("annualFilterLevel"); if(level)level.value="";
      ["annualFilterBidang","annualFilterBagian"].forEach(id=>{const el=document.getElementById(id);if(el)el.value="";});
      if(ms)ms.value="0"; if(me)me.value="11";
      populateAnnualDimensionOptions(); populateAnnualMonthOptions(); populateAnnualYearOptions();
      updateAnnualFilterSummary(); renderAnnualReport();
    }

    const REPORT_COLORS = [
      "#26C9E8", "#00e6b8", "#7B61FF", "#D85CFF",
      "#ffad33", "#22d3ee", "#a78bfa", "#f472b6"
    ];

    function reportNum(v) {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    }

    function reportRp(v) {
      return "Rp " + Math.round(reportNum(v)).toLocaleString("id-ID");
    }

    function reportPct(v) {
      const n = Number(v);
      return (Number.isFinite(n) ? n : 0).toLocaleString("id-ID", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 1
      }) + "%";
    }

    function normalizeReportText(v) {
      return String(v ?? "").trim();
    }

    // =====================================================
    // PARSER TIMELINE LAPORAN — PRIORITAS UTAMA: KOLOM TIMELINE
    // Mendukung:
    // 1) JULI / AGUSTUS / ... / JUNI
    // 2) Jul / Agu / ... / Jun
    // 3) "Juli 2025", "01 Juli 2025"
    // 4) dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd
    // 5) rentang tanggal, mengambil tanggal/bulan pertama
    // =====================================================
    function getReportDateMonth(v) {
      const raw = normalizeReportText(v);
      if (!raw) return null;

      const upper = raw
        .toUpperCase()
        .replace(/\s+/g, " ")
        .trim();

      const monthAliases = {
        "JANUARI": 0, "JAN": 0,
        "FEBRUARI": 1, "FEBUARI": 1, "FEB": 1,
        "MARET": 2, "MAR": 2,
        "APRIL": 3, "APR": 3,
        "MEI": 4, "MAY": 4,
        "JUNI": 5, "JUN": 5,
        "JULI": 6, "JUL": 6,
        "AGUSTUS": 7, "AGUST": 7, "AGU": 7, "AUG": 7,
        "SEPTEMBER": 8, "SEPT": 8, "SEP": 8,
        "OKTOBER": 9, "OKT": 9, "OCT": 9,
        "NOVEMBER": 10, "NOV": 10,
        "DESEMBER": 11, "DES": 11, "DEC": 11
      };

      // TIMELINE berupa nama bulan:
      // contoh "JULI", "Juli 2025", "01 Juli 2025",
      // atau "Juli - Agustus 2025".
      const monthPattern = new RegExp(
        "\\b(JANUARI|JAN|FEBRUARI|FEBUARI|FEB|MARET|MAR|APRIL|APR|MEI|MAY|JUNI|JUN|JULI|JUL|AGUSTUS|AGUST|AGU|AUG|SEPTEMBER|SEPT|SEP|OKTOBER|OKT|OCT|NOVEMBER|NOV|DESEMBER|DES|DEC)\\b",
        "i"
      );
      const monthMatch = upper.match(monthPattern);
      if (monthMatch) {
        const key = monthMatch[1].toUpperCase();
        return {
          year: null,
          month: monthAliases[key]
        };
      }

      // dd/mm/yyyy atau dd-mm-yyyy, termasuk bila menjadi bagian
      // dari rentang seperti "01/07/2025 - 31/07/2025".
      let m = raw.match(/(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
      if (m) {
        return {
          year: Number(m[3]),
          month: Number(m[2]) - 1
        };
      }

      // yyyy-mm-dd / yyyy/mm/dd.
      m = raw.match(/(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
      if (m) {
        return {
          year: Number(m[1]),
          month: Number(m[2]) - 1
        };
      }

      // Fallback untuk Date/string tanggal yang valid.
      const d = new Date(raw);
      if (!Number.isNaN(d.getTime())) {
        return {
          year: d.getFullYear(),
          month: d.getMonth()
        };
      }

      return null;
    }

    function getReportMonthFromTimeline(item) {
      // PENTING:
      // Grafik laporan HARUS mengikuti kolom TIMELINE.
      // Kolom tanggal lain hanya menjadi fallback bila TIMELINE kosong
      // atau benar-benar tidak dapat dibaca.
      const timeline = normalizeReportText(item?.TIMELINE);

      if (timeline) {
        const parsedTimeline = getReportDateMonth(timeline);
        if (parsedTimeline) return parsedTimeline;
      }

      const fallbackCandidates = [
        item?.TANGGAL_PPA,
        item?.TGL_SELESAI_PEKERJAAN,
        item?.TANGGAL_PENCAIRAN
      ];

      for (const value of fallbackCandidates) {
        const parsed = getReportDateMonth(value);
        if (parsed) return parsed;
      }

      return null;
    }

    // Urutan bulan ditentukan oleh level: Yayasan Jan-Des, Pendidikan Jul-Jun.
    function isYayasanReportLevel(level) {
      return normalizeReportText(level).toUpperCase().includes("YAYASAN");
    }
    function getReportMonthIndex(monthIndex, level) {
      return isYayasanReportLevel(level) ? monthIndex : getAcademicMonthIndex(monthIndex);
    }
    function getAcademicMonthIndex(monthIndex) {
      const map = {6:0,7:1,8:2,9:3,10:4,11:5,0:6,1:7,2:8,3:9,4:10,5:11};
      return Object.prototype.hasOwnProperty.call(map, monthIndex) ? map[monthIndex] : null;
    }

    function getReportMonthLabel(monthIndex, level) {
      const academic = ["Jul","Agu","Sep","Okt","Nov","Des","Jan","Feb","Mar","Apr","Mei","Jun"];
      const calendar = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
      return (isYayasanReportLevel(level) ? calendar : academic)[monthIndex] || "";
    }
    function populateReportMonthOptions() {
      const level = document.getElementById("reportFilterLevel")?.value || "";
      const months = isYayasanReportLevel(level)
        ? ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"]
        : ["Juli","Agustus","September","Oktober","November","Desember","Januari","Februari","Maret","April","Mei","Juni"];
      [["reportFilterMonthStart",0],["reportFilterMonthEnd",11]].forEach(([id,def]) => {
        const el=document.getElementById(id); if(!el) return;
        const previous=Number(el.value); el.innerHTML="";
        months.forEach((label,i)=>{const opt=document.createElement("option");opt.value=String(i);opt.textContent=label;el.appendChild(opt);});
        el.value=Number.isInteger(previous)&&previous>=0&&previous<12?String(previous):String(def);
      });
    }
    function reportStatusClass(status) {
      const s = normalizeReportText(status).toUpperCase();
      if (s === "DONE") return "done";
      if (s === "PROGRES") return "progres";
      if (s === "PROSES PENCAIRAN HARGA") return "proses";
      return "pending";
    }

    function reportFillBar(id, value) {
      const el = document.getElementById(id);
      if (!el) return;
      const safe = Math.max(0, Math.min(100, Number(value) || 0));
      el.style.width = safe + "%";
    }

    function populateReportPeriodeOptions() {
      const select = document.getElementById("reportFilterPeriode");
      if (!select) return;
      const level = document.getElementById("reportFilterLevel")?.value || "";
      const current = select.value;
      const rows = (Array.isArray(rawData) ? rawData : []).filter(x =>
        level && normalizeReportText(x.LEVEL).toUpperCase() === level.toUpperCase());
      const periods = [...new Set(rows.map(x => normalizeReportText(x.PERIODE_THN)).filter(Boolean))]
        .sort((a,b) => a.localeCompare(b,"id",{numeric:true}));
      select.innerHTML = '<option value="">Semua Periode</option>';
      periods.forEach(period => { const opt=document.createElement("option"); opt.value=period; opt.textContent=period; select.appendChild(opt); });
      if (periods.includes(current)) select.value=current;
      select.disabled = !level;
    }

    function populateReportBidangOptions() {
      const select=document.getElementById("reportFilterBidang"); if(!select) return;
      const level=document.getElementById("reportFilterLevel")?.value || "";
      const current=select.value;
      const rows=(Array.isArray(rawData)?rawData:[]).filter(x=>level && normalizeReportText(x.LEVEL).toUpperCase()===level.toUpperCase());
      const options=[...new Set(rows.map(x=>normalizeReportText(x.BIDANG)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"id"));
      select.innerHTML='<option value="">Semua Bidang</option>';
      options.forEach(value=>{const opt=document.createElement("option");opt.value=value;opt.textContent=value;select.appendChild(opt);});
      if(options.includes(current)) select.value=current;
      select.disabled=!level;
    }

    function populateReportBagianOptions() {
      const select = document.getElementById("reportFilterBagian"); if (!select) return;
      const level = document.getElementById("reportFilterLevel")?.value || "";
      const bidang = document.getElementById("reportFilterBidang")?.value || "";
      const current = select.value;
      const rows = (Array.isArray(rawData) ? rawData : []).filter(x => level &&
        normalizeReportText(x.LEVEL).toUpperCase() === level.toUpperCase() &&
        (!bidang || normalizeReportText(x.BIDANG) === bidang));
      const all = [...new Set(rows.map(x => normalizeReportText(x.BAGIAN)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"id"));
      select.innerHTML = '<option value="">Semua Bagian</option>';
      all.forEach(bagian=>{const opt=document.createElement("option");opt.value=bagian;opt.textContent=bagian;select.appendChild(opt);});
      if(all.includes(current)) select.value=current;
      select.disabled = !level;
      const count=document.getElementById("settingBagianCount"); if(count) count.textContent=all.length+" pilihan";
    }

    function populateLevelFilterOptions(selectId) {
      const select = document.getElementById(selectId);
      if (!select) return;
      const current = select.value || "";
      const levels = [...new Set((Array.isArray(rawData) ? rawData : [])
        .map(item => normalizeReportText(item.LEVEL)).filter(Boolean))]
        .sort((a,b) => a.localeCompare(b, "id"));
      select.innerHTML = '<option value="">Pilih Level terlebih dahulu</option>';
      levels.forEach(level => {
        const option = document.createElement("option");
        option.value = level;
        option.textContent = level;
        select.appendChild(option);
      });
      if (levels.includes(current)) select.value = current;
    }

    function applyReportFilters() {
      const periode = document.getElementById("reportFilterPeriode")?.value || "";
      const bidang = document.getElementById("reportFilterBidang")?.value || "";
      const bagian = document.getElementById("reportFilterBagian")?.value || "";
      const level = document.getElementById("reportFilterLevel")?.value || "";
      if (!level) {
        reportFilteredData = []; reportTrendFilteredData = [];
        ["reportFilterPeriode","reportFilterMonthStart","reportFilterMonthEnd","reportFilterBidang","reportFilterBagian","reportFilterStatusWork","reportFilterStatusCair","reportFilterSearch"].forEach(id=>{const el=document.getElementById(id);if(el)el.disabled=true;});
        updateReportPrintSummary(); renderReportAll();
        const empty=document.getElementById("reportDetailEmpty"); if(empty){empty.classList.remove("hidden");empty.textContent="Pilih Level terlebih dahulu untuk menampilkan laporan.";}
        return;
      }
      ["reportFilterPeriode","reportFilterMonthStart","reportFilterMonthEnd","reportFilterBidang","reportFilterBagian","reportFilterStatusWork","reportFilterStatusCair","reportFilterSearch"].forEach(id=>{const el=document.getElementById(id);if(el)el.disabled=false;});
      const statusWork = document.getElementById("reportFilterStatusWork")?.value || "";
      const statusCair = document.getElementById("reportFilterStatusCair")?.value || "";
      const monthStart = Number(document.getElementById("reportFilterMonthStart")?.value ?? 0);
      const monthEnd = Number(document.getElementById("reportFilterMonthEnd")?.value ?? 11);
      const monthRangeStart = Math.min(monthStart, monthEnd);
      const monthRangeEnd = Math.max(monthStart, monthEnd);
      const search = (document.getElementById("reportFilterSearch")?.value || "").toLowerCase().trim();

      const matchesReportMonthRange = (item) => {
        const parsed = getReportMonthFromTimeline(item);
        if (!parsed || parsed.month < 0) return false;
        const monthIndex = getReportMonthIndex(parsed.month, level);
        return monthIndex !== null && monthIndex >= monthRangeStart && monthIndex <= monthRangeEnd;
      };

      reportFilteredData = (Array.isArray(rawData) ? rawData : []).filter(item => {
        const matchPeriode = !periode || normalizeReportText(item.PERIODE_THN) === periode;
        const matchBidang = !bidang || normalizeReportText(item.BIDANG) === bidang;
        const matchBagian = !bagian || normalizeReportText(item.BAGIAN) === bagian;
        const matchLevel = !level || normalizeReportText(item.LEVEL).toUpperCase() === level.toUpperCase();
        const matchWork = !statusWork || normalizeReportText(item.STATUS_PEKERJAAN) === statusWork;
        const matchCair = !statusCair || normalizeReportText(item.STATUS_PENCAIRAN) === statusCair;

        const text = [
          item.VENDOR,
          item.BAGIAN,
          item.BIDANG,
          item.RENCANA_ANGGARAN_KERJA,
          item.PERIODE_THN,
          item.TIMELINE,
          item.KATEGORI,
          item.JENIS_PENGADAAN
        ].map(normalizeReportText).join(" ").toLowerCase();

        return matchPeriode && matchBidang && matchBagian && matchLevel &&
               matchWork && matchCair && matchesReportMonthRange(item) && (!search || text.includes(search));
      });

      reportTrendFilteredData = (Array.isArray(rawData)?rawData:[]).filter(item=>{
        const matchPeriode=!periode||normalizeReportText(item.PERIODE_THN)===periode;
        const matchBidang=!bidang||normalizeReportText(item.BIDANG)===bidang;
        const matchBagian=!bagian||normalizeReportText(item.BAGIAN)===bagian;
        const matchLevel=!level||normalizeReportText(item.LEVEL).toUpperCase()===level.toUpperCase();
        const matchWork=!statusWork||normalizeReportText(item.STATUS_PEKERJAAN)===statusWork;
        const matchCair=!statusCair||normalizeReportText(item.STATUS_PENCAIRAN)===statusCair;
        const text=[item.VENDOR,item.BAGIAN,item.BIDANG,item.RENCANA_ANGGARAN_KERJA,item.PERIODE_THN,item.TIMELINE,item.KATEGORI,item.JENIS_PENGADAAN].map(normalizeReportText).join(" ").toLowerCase();
        return matchPeriode&&matchBidang&&matchBagian&&matchLevel&&matchWork&&matchCair&&matchesReportMonthRange(item)&&(!search||text.includes(search));
      });
      updateReportPrintSummary();
      renderReportAll();
    }

    function updateReportPrintSummary() {
      const el = document.getElementById("reportPrintSummary");
      if (!el) return;

      const get = id => document.getElementById(id);
      const parts = [
        ["Periode", get("reportFilterPeriode")?.value || "Semua Periode"],
        ["Bidang", get("reportFilterBidang")?.value || "Semua Bidang"],
        ["Bagian", get("reportFilterBagian")?.value || "Semua Bagian"],
        ["Level", get("reportFilterLevel")?.value || "Semua Level"],
        ["Status Pekerjaan", get("reportFilterStatusWork")?.value || "Semua Status"],
        ["Status Pencairan", get("reportFilterStatusCair")?.value || "Semua Status"],
        ["Bulan Grafik", procurementMonthRangeLabel(
          getAcademicMonthRange("reportFilterMonthStart","reportFilterMonthEnd").start,
          getAcademicMonthRange("reportFilterMonthStart","reportFilterMonthEnd").end
        )],
        ["Pencarian", get("reportFilterSearch")?.value || "Semua Data"]
      ];

      el.innerHTML = "<strong>Filter Laporan:</strong> " +
        parts.map(([label,value]) => label + " = " + value).join(" &nbsp;•&nbsp; ") +
        " &nbsp;|&nbsp; <strong>" + reportFilteredData.length.toLocaleString("id-ID") + " transaksi</strong>";
    }

    function resetReportFilters() {
      ["reportFilterPeriode","reportFilterBidang","reportFilterBagian",
       "reportFilterStatusWork","reportFilterStatusCair","reportFilterSearch"]
       .forEach(id => {
         const el = document.getElementById(id);
         if (el) el.value = "";
       });
      const reportMonthStart=document.getElementById("reportFilterMonthStart");
      const reportMonthEnd=document.getElementById("reportFilterMonthEnd");
      if(reportMonthStart) reportMonthStart.value="0";
      if(reportMonthEnd) reportMonthEnd.value="11";
      populateReportPeriodeOptions(); populateReportBidangOptions(); populateReportBagianOptions(); populateReportMonthOptions();
      applyReportFilters();
    }

    // =====================================================
    // ANALISA PROCUREMENT DINAMIS
    // Semua perhitungan menggunakan reportFilteredData sehingga
    // otomatis berubah saat Periode/Bidang/Bagian/Status/Search difilter.
    // =====================================================
    function renderReportAnalysis() {
      const data = Array.isArray(reportFilteredData) ? reportFilteredData : [];
      const get = id => document.getElementById(id);
      const periode = get("reportFilterPeriode")?.value || "";
      const bidang = get("reportFilterBidang")?.value || "";
      const bagian = get("reportFilterBagian")?.value || "";
      const level = get("reportFilterLevel")?.value || "";
      const statusWork = get("reportFilterStatusWork")?.value || "";
      const statusCair = get("reportFilterStatusCair")?.value || "";

      const scopeParts = [];
      if (periode) scopeParts.push("Periode " + periode);
      if (bidang) scopeParts.push(bidang);
      if (bagian) scopeParts.push(bagian);
      if (level) scopeParts.push("Level " + level);
      if (statusWork) scopeParts.push(statusWork);
      if (statusCair) scopeParts.push(statusCair);
      const scope = scopeParts.length ? scopeParts.join(" • ") : "Semua Periode";

      if (get("reportAnalysisBadge")) get("reportAnalysisBadge").innerHTML = '<i class="fa-solid fa-filter"></i> ' + scope;
      if (get("reportAnalysisSubtitle")) get("reportAnalysisSubtitle").textContent = data.length ? ("Analisa otomatis untuk " + data.length.toLocaleString("id-ID") + " transaksi sesuai filter laporan aktif.") : "Tidak ada transaksi yang sesuai dengan filter laporan aktif.";

      if (!data.length) {
        ["analysisMetricRealisasi","analysisMetricEfisiensi","analysisMetricDone","analysisMetricCair"].forEach(id => { if(get(id)) get(id).textContent = "0"; });
        if(get("analysisMetricRealisasiNote")) get("analysisMetricRealisasiNote").textContent = "Tidak ada data";
        if(get("analysisMetricEfisiensiNote")) get("analysisMetricEfisiensiNote").textContent = "Tidak ada data";
        if(get("analysisMetricDoneNote")) get("analysisMetricDoneNote").textContent = "Tidak ada data";
        if(get("analysisMetricCairNote")) get("analysisMetricCairNote").textContent = "Tidak ada data";
        if(get("reportAnalysisNarrative")) get("reportAnalysisNarrative").textContent = "Belum terdapat data procurement pada kombinasi filter yang dipilih, sehingga belum dapat dibuat analisa kinerja.";
        if(get("reportAnalysisHighlights")) get("reportAnalysisHighlights").innerHTML = "<li>Tidak ada transaksi yang memenuhi filter.</li><li>Silakan pilih periode atau reset filter untuk melihat analisa.</li>";
        return;
      }

      let anggaran=0, diajukan=0, realisasi=0, efisiensi=0, done=0, cair=0, prosesCair=0;
      const bidangMap={}, bagianMap={}, vendorMap={};
      data.forEach(item => {
        const a=reportNum(item.NOMINAL_ANGGARAN), d=reportNum(item.NOMINAL_DIAJUKAN), r=reportNum(item.REALISASI);
        anggaran+=a; diajukan+=d; realisasi+=r;
        efisiensi += (item.EFISIENSI === "" || item.EFISIENSI == null) ? (a-r) : reportNum(item.EFISIENSI);
        const sw=normalizeReportText(item.STATUS_PEKERJAAN).toUpperCase();
        const sc=normalizeReportText(item.STATUS_PENCAIRAN).toUpperCase();
        if(sw === "DONE") done++;
        if(sc === "CAIR TAGIHAN" || sc === "CAIR") cair++; else if(sc) prosesCair++;
        const b=normalizeReportText(item.BIDANG)||"Tanpa Bidang";
        const bg=normalizeReportText(item.BAGIAN)||"Tanpa Bagian";
        const v=normalizeReportText(item.VENDOR)||"Tanpa Vendor";
        if(!bidangMap[b]) bidangMap[b]={count:0,realisasi:0,anggaran:0}; bidangMap[b].count++; bidangMap[b].realisasi+=r; bidangMap[b].anggaran+=a;
        if(!bagianMap[bg]) bagianMap[bg]={count:0,realisasi:0}; bagianMap[bg].count++; bagianMap[bg].realisasi+=r;
        vendorMap[v]=(vendorMap[v]||0)+r;
      });

      const pctRealisasi=anggaran ? realisasi/anggaran*100 : 0;
      const pctDiajukan=anggaran ? diajukan/anggaran*100 : 0;
      const pctDone=data.length ? done/data.length*100 : 0;
      const pctCair=data.length ? cair/data.length*100 : 0;
      const efisiensiPct=anggaran ? efisiensi/anggaran*100 : 0;
      const gapDiajukanRealisasi=Math.max(0,diajukan-realisasi);

      if(get("analysisMetricRealisasi")) get("analysisMetricRealisasi").textContent=reportPct(pctRealisasi);
      if(get("analysisMetricEfisiensi")) get("analysisMetricEfisiensi").textContent=reportRp(efisiensi);
      if(get("analysisMetricDone")) get("analysisMetricDone").textContent=reportPct(pctDone);
      if(get("analysisMetricCair")) get("analysisMetricCair").textContent=reportPct(pctCair);
      if(get("analysisMetricRealisasiNote")) get("analysisMetricRealisasiNote").textContent=reportRp(realisasi)+" dari "+reportRp(anggaran);
      if(get("analysisMetricEfisiensiNote")) get("analysisMetricEfisiensiNote").textContent=reportPct(efisiensiPct)+" dari anggaran";
      if(get("analysisMetricDoneNote")) get("analysisMetricDoneNote").textContent=done.toLocaleString("id-ID")+" dari "+data.length.toLocaleString("id-ID")+" transaksi";
      if(get("analysisMetricCairNote")) get("analysisMetricCairNote").textContent=cair.toLocaleString("id-ID")+" cair • "+prosesCair.toLocaleString("id-ID")+" lainnya";

      const topBidang=Object.entries(bidangMap).sort((a,b)=>b[1].realisasi-a[1].realisasi)[0];
      const topBagian=Object.entries(bagianMap).sort((a,b)=>b[1].realisasi-a[1].realisasi)[0];
      const topVendor=Object.entries(vendorMap).sort((a,b)=>b[1]-a[1])[0];
      const statusDesc = pctDone >= 80 ? "tingkat penyelesaian transaksi tergolong tinggi" : pctDone >= 50 ? "penyelesaian transaksi berada pada tingkat menengah" : "masih terdapat porsi transaksi yang perlu ditindaklanjuti";
      const realizationDesc = pctRealisasi >= 95 ? "realisasi anggaran sangat tinggi" : pctRealisasi >= 80 ? "realisasi anggaran sudah cukup kuat" : pctRealisasi >= 60 ? "realisasi anggaran masih perlu didorong" : "realisasi anggaran relatif rendah dan memerlukan perhatian";
      const cashDesc = pctCair >= 90 ? "proses pencairan berjalan sangat baik" : pctCair >= 70 ? "sebagian besar transaksi telah memasuki tahap pencairan" : "masih terdapat transaksi yang belum cair";

      const narrative = "Berdasarkan "+scope+", terdapat "+data.length.toLocaleString("id-ID")+" transaksi procurement dengan total anggaran "+reportRp(anggaran)+", pengajuan "+reportRp(diajukan)+", dan realisasi "+reportRp(realisasi)+". Tingkat realisasi mencapai "+reportPct(pctRealisasi)+" dengan efisiensi/sisa anggaran sebesar "+reportRp(efisiensi)+" ("+reportPct(efisiensiPct)+"). Dari sisi pelaksanaan, "+reportPct(pctDone)+" transaksi telah berstatus DONE sehingga "+statusDesc+". Dari sisi keuangan, "+reportPct(pctCair)+" transaksi tercatat telah cair; "+cashDesc+". Secara keseluruhan, "+realizationDesc+".";
      if(get("reportAnalysisNarrative")) get("reportAnalysisNarrative").textContent=narrative;

      const highlights=[];
      highlights.push("Realisasi "+reportPct(pctRealisasi)+" dari anggaran; gap pengajuan terhadap realisasi sebesar "+reportRp(gapDiajukanRealisasi)+".");
      highlights.push("Efisiensi/sisa anggaran sebesar "+reportRp(efisiensi)+" atau "+reportPct(efisiensiPct)+" dari total anggaran.");
      if(topBidang) highlights.push("Bidang dengan realisasi terbesar: "+topBidang[0]+" sebesar "+reportRp(topBidang[1].realisasi)+".");
      if(topBagian) highlights.push("Bagian dengan realisasi terbesar: "+topBagian[0]+" sebesar "+reportRp(topBagian[1].realisasi)+".");
      if(topVendor) highlights.push("Vendor dengan nilai realisasi terbesar: "+topVendor[0]+" sebesar "+reportRp(topVendor[1])+".");
      if(pctDone<80) highlights.push("Prioritas tindak lanjut: transaksi yang belum DONE perlu dipantau agar penyelesaian procurement tidak tertunda.");
      if(pctCair<90) highlights.push("Prioritas keuangan: transaksi yang belum cair perlu dimonitor pada proses pembayaran.");
      if(get("reportAnalysisHighlights")) get("reportAnalysisHighlights").innerHTML=highlights.slice(0,6).map(x=>"<li>"+x+"</li>").join("");
    }

    function renderReportAll() {
      renderReportKpis();
      renderReportAnalysis();
      renderReportStatus();
      renderReportBidang();
      renderReportBagian();
      renderReportTrend();
      renderReportDetail();

      const count = document.getElementById("reportDataCount");
      if (count) count.textContent = reportFilteredData.length.toLocaleString("id-ID");
    }

    // Menghasilkan periode pembanding sesuai level laporan:
    // Yayasan memakai tahun kalender (2025 -> 2024),
    // Direktorat Pendidikan memakai tahun akademik (2025/2026 -> 2024/2025).
    function getPreviousReportPeriod(period, level) {
      const value = String(period || "").trim();
      if (!value) return "";
      if (isYayasanReportLevel(level)) {
        const yearMatch = value.match(/^(\d{4})$/);
        return yearMatch ? String(Number(yearMatch[1]) - 1) : "";
      }
      const academicMatch = value.match(/^(\d{4})\s*\/\s*(\d{4})$/);
      if (!academicMatch) return "";
      return `${Number(academicMatch[1]) - 1}/${Number(academicMatch[2]) - 1}`;
    }

    function getReportKpiMetrics(data) {
      let anggaran = 0, diajukan = 0, realisasi = 0, efisiensi = 0;
      const rows = Array.isArray(data) ? data : [];
      rows.forEach(item => {
        anggaran += reportNum(item.NOMINAL_ANGGARAN);
        diajukan += reportNum(item.NOMINAL_DIAJUKAN);
        realisasi += reportNum(item.REALISASI);
        const ef = item.EFISIENSI === "" || item.EFISIENSI == null
          ? reportNum(item.NOMINAL_ANGGARAN) - reportNum(item.REALISASI)
          : reportNum(item.EFISIENSI);
        efisiensi += ef;
      });
      return {
        count: rows.length,
        anggaran,
        diajukan,
        realisasi,
        efisiensi,
        persenRealisasi: anggaran ? (realisasi / anggaran) * 100 : 0
      };
    }

    function getPreviousReportKpiData(previousPeriod) {
      if (!previousPeriod) return [];
      const level = document.getElementById("reportFilterLevel")?.value || "";
      const bidang = document.getElementById("reportFilterBidang")?.value || "";
      const bagian = document.getElementById("reportFilterBagian")?.value || "";
      const statusWork = document.getElementById("reportFilterStatusWork")?.value || "";
      const statusCair = document.getElementById("reportFilterStatusCair")?.value || "";
      const search = (document.getElementById("reportFilterSearch")?.value || "").toLowerCase().trim();
      const range = getAcademicMonthRange("reportFilterMonthStart","reportFilterMonthEnd");

      return (Array.isArray(rawData) ? rawData : []).filter(item => {
        // Perbandingan wajib berasal dari level yang sama agar data Yayasan
        // tidak tercampur dengan data Direktorat Pendidikan.
        if (!level || normalizeReportText(item.LEVEL).toUpperCase() !== level.toUpperCase()) return false;
        if (normalizeReportText(item.PERIODE_THN) !== previousPeriod) return false;
        if (bidang && normalizeReportText(item.BIDANG) !== bidang) return false;
        if (bagian && normalizeReportText(item.BAGIAN) !== bagian) return false;
        if (statusWork && normalizeReportText(item.STATUS_PEKERJAAN) !== statusWork) return false;
        if (statusCair && normalizeReportText(item.STATUS_PENCAIRAN) !== statusCair) return false;
        const parsed = getReportMonthFromTimeline(item);
        if (!parsed || !Number.isFinite(parsed.month)) return false;
        const levelMonthIndex = getReportMonthIndex(parsed.month, level);
        if (levelMonthIndex === null || levelMonthIndex < range.start || levelMonthIndex > range.end) return false;
        if (search) {
          const text = [item.VENDOR,item.BAGIAN,item.BIDANG,item.RENCANA_ANGGARAN_KERJA,item.PERIODE_THN,item.TIMELINE,item.KATEGORI,item.JENIS_PENGADAAN]
            .map(normalizeReportText).join(" ").toLowerCase();
          if (!text.includes(search)) return false;
        }
        return true;
      });
    }

    function setReportKpiComparison(id, currentValue, previousValue, previousPeriod, mode="percent") {
      const el = document.getElementById(id);
      if (!el) return;
      if (!previousPeriod) {
        el.className = "report-kpi-compare is-flat";
        el.innerHTML = '<i class="fa-solid fa-minus"></i><span>Pilih periode untuk melihat perbandingan</span>';
        return;
      }

      const cur = Number(currentValue) || 0;
      const prev = Number(previousValue) || 0;
      let delta = 0;
      let text = "0%";
      let icon = "fa-minus";
      let cls = "is-flat";

      if (mode === "point") {
        delta = cur - prev;
        text = `${delta >= 0 ? "+" : ""}${delta.toLocaleString("id-ID", {minimumFractionDigits:0, maximumFractionDigits:2})} poin`;
      } else if (prev === 0 && cur > 0) {
        text = "Baru";
        delta = 1;
      } else if (prev !== 0) {
        delta = ((cur - prev) / Math.abs(prev)) * 100;
        text = `${delta >= 0 ? "+" : ""}${delta.toLocaleString("id-ID", {minimumFractionDigits:0, maximumFractionDigits:2})}%`;
      }

      if (delta > 0.000001) { cls = "is-up"; icon = "fa-arrow-trend-up"; }
      else if (delta < -0.000001) { cls = "is-down"; icon = "fa-arrow-trend-down"; }

      const previousLabel = mode === "point" ? reportPct(prev) : reportRp(prev);
      el.className = `report-kpi-compare ${cls}`;
      el.innerHTML = `<i class="fa-solid ${icon}"></i><span>${text}</span><span class="compare-period">vs ${previousPeriod} (${previousLabel})</span>`;
    }

    function renderReportKpis() {
      const current = getReportKpiMetrics(reportFilteredData);
      const selectedPeriod = document.getElementById("reportFilterPeriode")?.value || "";
      const selectedLevel = document.getElementById("reportFilterLevel")?.value || "";
      const previousPeriod = getPreviousReportPeriod(selectedPeriod, selectedLevel);
      const previousData = getPreviousReportKpiData(previousPeriod);
      const previous = getReportKpiMetrics(previousData);

      const map = {
        reportKpiCount: current.count.toLocaleString("id-ID"),
        reportKpiAnggaran: reportRp(current.anggaran),
        reportKpiDiajukan: reportRp(current.diajukan),
        reportKpiRealisasi: reportRp(current.realisasi),
        reportKpiEfisiensi: reportRp(current.efisiensi),
        reportKpiPersen: reportPct(current.persenRealisasi)
      };

      Object.entries(map).forEach(([id,val]) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
      });

      setReportKpiComparison("reportKpiCountCompare", current.count, previous.count, previousPeriod);
      setReportKpiComparison("reportKpiAnggaranCompare", current.anggaran, previous.anggaran, previousPeriod);
      setReportKpiComparison("reportKpiDiajukanCompare", current.diajukan, previous.diajukan, previousPeriod);
      setReportKpiComparison("reportKpiRealisasiCompare", current.realisasi, previous.realisasi, previousPeriod);
      setReportKpiComparison("reportKpiEfisiensiCompare", current.efisiensi, previous.efisiensi, previousPeriod);
      setReportKpiComparison("reportKpiPersenCompare", current.persenRealisasi, previous.persenRealisasi, previousPeriod, "point");

      let done = 0;
      reportFilteredData.forEach(item => {
        if (normalizeReportText(item.STATUS_PEKERJAAN).toUpperCase() === "DONE") done++;
      });

      const diajukanPct = current.anggaran ? (current.diajukan / current.anggaran) * 100 : 0;
      const donePct = current.count ? (done / current.count) * 100 : 0;

      const perfReal = document.getElementById("reportPerfRealisasi");
      const perfDia = document.getElementById("reportPerfDiajukan");
      const perfDone = document.getElementById("reportPerfDone");
      if (perfReal) perfReal.textContent = reportPct(current.persenRealisasi);
      if (perfDia) perfDia.textContent = reportPct(diajukanPct);
      if (perfDone) perfDone.textContent = reportPct(donePct);

      reportFillBar("reportPerfRealisasiBar", current.persenRealisasi);
      reportFillBar("reportPerfDiajukanBar", diajukanPct);
      reportFillBar("reportPerfDoneBar", donePct);
    }

    function renderReportStatus() {
      const workEl = document.getElementById("reportStatusWorkGrid");
      const cairEl = document.getElementById("reportStatusCairGrid");
      if (!workEl || !cairEl) return;

      const workStatuses = [
        ["DONE", "DONE"],
        ["PROGRES", "PROGRES"],
        ["PROSES PENCAIRAN HARGA", "PROSES"],
        ["PENDING", "PENDING"]
      ];

      const cairStatuses = [
        ["CAIR TAGIHAN", "CAIR"],
        ["PROSES", "PROSES"]
      ];

      const statusIcons = { DONE: "fa-circle-check", PROGRES: "fa-magnifying-glass-chart", PROSES: "fa-gear", PENDING: "fa-hourglass-half", CAIR: "fa-money-bill-wave" };
      const statusColors = { DONE: "done", PROGRES: "progres", PROSES: "proses", PENDING: "pending", CAIR: "cair" };
      const makeCards = (statuses) => {
        const total = reportFilteredData.length || 1;
        return statuses.map(([key,label]) => {
          const count = reportFilteredData.filter(item =>
            normalizeReportText(item.STATUS_PEKERJAAN).toUpperCase() === key ||
            normalizeReportText(item.STATUS_PENCAIRAN).toUpperCase() === key
          ).length;
          const pct = (count / total) * 100;
          return `
            <div class="report-status-box status-${statusColors[label === "CAIR" ? "CAIR" : label] || statusColors[key] || "done"}">
              <div class="report-status-icon"><i class="fa-solid ${statusIcons[label] || statusIcons[key] || "fa-circle-check"}"></i></div>
              <div class="report-status-name">${label}</div>
              <div class="report-status-count">${count}</div>
              <div class="report-status-pct">${reportPct(pct)}</div>
              <div class="report-status-bar"><span style="width:${Math.min(100,pct)}%"></span></div>
            </div>
          `;
        }).join("");
      };

      workEl.innerHTML = makeCards(workStatuses);
      cairEl.innerHTML = makeCards(cairStatuses);
    }

    function renderReportBidang() {
      const tbody = document.getElementById("reportBidangBody");
      if (!tbody) return;

      const groups = {};
      reportFilteredData.forEach(item => {
        const key = normalizeReportText(item.BIDANG) || "TANPA BIDANG";
        if (!groups[key]) groups[key] = {count:0,anggaran:0,diajukan:0,realisasi:0,efisiensi:0};
        groups[key].count++;
        groups[key].anggaran += reportNum(item.NOMINAL_ANGGARAN);
        groups[key].diajukan += reportNum(item.NOMINAL_DIAJUKAN);
        groups[key].realisasi += reportNum(item.REALISASI);
        groups[key].efisiensi += item.EFISIENSI === "" || item.EFISIENSI == null
          ? reportNum(item.NOMINAL_ANGGARAN) - reportNum(item.REALISASI)
          : reportNum(item.EFISIENSI);
      });

      const rows = Object.entries(groups).sort((a,b) => b[1].realisasi - a[1].realisasi);

      if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="report-empty">Tidak ada data.</td></tr>';
        return;
      }

      tbody.innerHTML = rows.map(([name,g]) => `
        <tr>
          <td class="report-name-cell"><span class="report-table-dot"></span><span>${name}</span></td>
          <td class="num">${g.count.toLocaleString("id-ID")}</td>
          <td class="num">${reportRp(g.anggaran)}</td>
          <td class="num">${reportRp(g.diajukan)}</td>
          <td class="num">${reportRp(g.realisasi)}</td>
          <td class="num report-efficiency-cell">${reportRp(g.efisiensi)}</td>
          <td class="num report-percent-cell"><span>${reportPct(g.anggaran ? g.realisasi/g.anggaran*100 : 0)}</span><span class="report-table-progress"><i style="width:${Math.max(0,Math.min(100,g.anggaran ? g.realisasi/g.anggaran*100 : 0))}%"></i></span></td>
        </tr>
      `).join("");
    }

    function renderReportBagian() {
      const tbody = document.getElementById("reportBagianBody");
      if (!tbody) return;

      const groups = {};
      reportFilteredData.forEach(item => {
        const key = normalizeReportText(item.BAGIAN) || "TANPA BAGIAN";
        if (!groups[key]) groups[key] = {count:0,anggaran:0,realisasi:0};
        groups[key].count++;
        groups[key].anggaran += reportNum(item.NOMINAL_ANGGARAN);
        groups[key].realisasi += reportNum(item.REALISASI);
      });

      const rows = Object.entries(groups)
        .sort((a,b) => b[1].realisasi - a[1].realisasi)
        .slice(0, 15);

      if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="4" class="report-empty">Tidak ada data.</td></tr>';
        return;
      }

      tbody.innerHTML = rows.map(([name,g]) => `
        <tr>
          <td class="report-name-cell"><span class="report-table-dot"></span><span>${name}</span></td>
          <td class="num">${g.count.toLocaleString("id-ID")}</td>
          <td class="num">${reportRp(g.realisasi)}</td>
          <td class="num report-percent-cell"><span>${reportPct(g.anggaran ? g.realisasi/g.anggaran*100 : 0)}</span><span class="report-table-progress"><i style="width:${Math.max(0,Math.min(100,g.anggaran ? g.realisasi/g.anggaran*100 : 0))}%"></i></span></td>
        </tr>
      `).join("");
    }

    function renderReportTrend() {
      const canvas = document.getElementById("reportTrendChart");
      if (!canvas || typeof Chart === "undefined") return;

      if (reportTrendChart) {
        reportTrendChart.destroy();
        reportTrendChart = null;
      }

      // Urutan bulan mengikuti level:
      // Yayasan = Januari–Desember; Direktorat Pendidikan = Juli–Juni.
      const trendSource = Array.isArray(reportTrendFilteredData) ? reportTrendFilteredData : [];
      const selectedLevel = document.getElementById("reportFilterLevel")?.value || "";
      const isYayasan = isYayasanReportLevel(selectedLevel);
      const monthRange = getAcademicMonthRange("reportFilterMonthStart","reportFilterMonthEnd");
      const selectedYear = document.getElementById("reportFilterPeriode")?.value || "";
      const periods = [...new Set(trendSource.map(x => normalizeReportText(x.PERIODE_THN)).filter(Boolean))]
        .sort((a,b) => a.localeCompare(b,"id",{numeric:true}));
      const actualPeriods = selectedYear ? [selectedYear] : (periods.length ? periods : ["Semua Periode"]);
      const calendarLabels = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
      const academicLabels = ["Jul","Agu","Sep","Okt","Nov","Des","Jan","Feb","Mar","Apr","Mei","Jun"];
      const allLabels = isYayasan ? calendarLabels : academicLabels;
      const labels = allLabels.slice(monthRange.start, monthRange.end + 1);
      const areaColors = ["#26C9E8","#7B61FF","#F04FA8","#FFB347","#22D7D4","#D8A7FF"];

      const datasets = actualPeriods.map((period, index) => {
        const color = REPORT_COLORS[index % REPORT_COLORS.length] || areaColors[index % areaColors.length];
        const monthly = Array(12).fill(0);
        const monthlyBudget = Array(12).fill(0);

        trendSource.forEach(item => {
          const itemPeriod = normalizeReportText(item.PERIODE_THN) || "Semua Periode";
          if (itemPeriod !== period) return;

          const parsed = getReportMonthFromTimeline(item);
          if (!parsed || parsed.month < 0 || parsed.month > 11) return;

          const monthIndex = getReportMonthIndex(parsed.month, selectedLevel);
          if (monthIndex === null || monthIndex < monthRange.start || monthIndex > monthRange.end) return;
          monthly[monthIndex] += reportNum(item.REALISASI);
          monthlyBudget[monthIndex] += reportNum(item.NOMINAL_ANGGARAN);
        });

        const monthlyPercent = monthly.map((value, i) =>
          monthlyBudget[i] > 0 ? (value / monthlyBudget[i]) * 100 : null
        );

        return {
          label: period,
          data: monthly.slice(monthRange.start, monthRange.end + 1),
          _monthlyPercent: monthlyPercent.slice(monthRange.start, monthRange.end + 1),
          borderColor: color,
          borderWidth: 2.2,
          backgroundColor: function(context) {
            const chart = context.chart;
            const area = chart.chartArea;
            if (!area) return color + "30";
            const gradient = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            gradient.addColorStop(0, color + "78");
            gradient.addColorStop(0.35, color + "4C");
            gradient.addColorStop(0.72, color + "20");
            gradient.addColorStop(1, color + "03");
            return gradient;
          },
          fill: true,
          tension: 0.48,
          cubicInterpolationMode: "monotone",
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: color,
          pointBorderColor: "#071426",
          pointBorderWidth: 1.5,
          pointHoverBackgroundColor: color,
          pointHoverBorderColor: "#ffffff",
          pointHoverBorderWidth: 1.5,
          borderCapStyle: "round",
          borderJoinStyle: "round",
          spanGaps: true,
          order: index
        };
      });

      const trendGlowPlugin = {
        id: "trendAreaGlowReport",
        beforeDatasetDraw(chart, args) {
          const meta = args.meta;
          if (!meta || !meta.dataset) return;
          const color = meta.dataset.options.borderColor || "#26C9E8";
          const ctx = chart.ctx;
          ctx.save();
          ctx.shadowColor = color;
          ctx.shadowBlur = 11;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 0;
        },
        afterDatasetDraw(chart) { chart.ctx.restore(); }
      };

      // Tampilkan persentase realisasi terhadap anggaran di atas setiap titik bulanan.
      const trendPercentLabelsPlugin = {
        id: "trendPercentLabelsReport",
        afterDatasetsDraw(chart) {
          const ctx = chart.ctx;
          ctx.save();
          ctx.font = "600 10px Inter, Arial, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          chart.data.datasets.forEach((dataset, datasetIndex) => {
            const meta = chart.getDatasetMeta(datasetIndex);
            if (meta.hidden) return;
            meta.data.forEach((point, pointIndex) => {
              const pct = dataset._monthlyPercent?.[pointIndex];
              if (!point || !Number.isFinite(pct)) return;
              const label = pct.toLocaleString("id-ID", {
                minimumFractionDigits: 0,
                maximumFractionDigits: 1
              }) + "%";
              ctx.fillStyle = dataset.borderColor || "#26C9E8";
              ctx.shadowColor = "rgba(0,0,0,.75)";
              ctx.shadowBlur = 3;
              ctx.fillText(label, point.x, point.y - 9);
            });
          });
          ctx.restore();
        }
      };

      reportTrendChart = new Chart(canvas.getContext("2d"), {
        type: "line",
        data: { labels, datasets },
        plugins: [trendGlowPlugin, trendPercentLabelsPlugin],
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 550, easing: "easeOutQuart" },
          interaction: { mode: "index", intersect: false },
          layout: { padding: { top: 18, right: 8, bottom: 2, left: 4 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: "rgba(4,14,30,.97)",
              borderColor: "rgba(155,92,255,.55)",
              borderWidth: 1,
              titleColor: "#fff",
              bodyColor: "#cbd5e1",
              padding: 10,
              displayColors: true,
              callbacks: {
                title: function(items) { return items.length ? "Timeline: " + items[0].label : ""; },
                label: function(ctx) {
                  const pct = ctx.dataset._monthlyPercent?.[ctx.dataIndex];
                  const pctText = Number.isFinite(pct)
                    ? " (" + pct.toLocaleString("id-ID", {maximumFractionDigits:1}) + "% dari anggaran)"
                    : " (anggaran belum tersedia)";
                  return ctx.dataset.label + " — Realisasi: " + reportRp(ctx.parsed.y || 0) + pctText;
                }
              }
            }
          },
          scales: {
            x: {
              offset: false,
              grid: { color: "rgba(190,115,220,.12)", lineWidth: 1, borderDash: [2, 4] },
              border: { display: false },
              ticks: { color: "#94a3b8", font: { size: 9, weight: "600" }, padding: 5 }
            },
            y: {
              beginAtZero: true,
              grid: { color: "rgba(190,115,220,.10)", lineWidth: 1, borderDash: [2, 4] },
              border: { display: false },
              ticks: {
                color: "#94a3b8",
                font: { size: 9 },
                padding: 5,
                callback: function(value) {
                  const n = Number(value);
                  if (n >= 1000000000) return "Rp " + (n / 1000000000).toFixed(1) + " M";
                  if (n >= 1000000) return "Rp " + (n / 1000000).toFixed(0) + " Jt";
                  return "Rp " + n.toLocaleString("id-ID");
                }
              }
            }
          }
        }
      });
    }

    function renderReportDetail() {
      const tbody = document.getElementById("reportDetailBody");
      const empty = document.getElementById("reportDetailEmpty");
      if (!tbody) return;

      if (!reportFilteredData.length) {
        tbody.innerHTML = "";
        if (empty) empty.classList.remove("hidden");
        return;
      }

      if (empty) empty.classList.add("hidden");

      tbody.innerHTML = reportFilteredData.map((item,index) => {
        const work = normalizeReportText(item.STATUS_PEKERJAAN) || "-";
        const cair = normalizeReportText(item.STATUS_PENCAIRAN) || "-";
        const cls = reportStatusClass(work);

        return `
          <tr>
            <td>${index + 1}</td>
            <td>${normalizeReportText(item.BIDANG) || "-"}</td>
            <td>${normalizeReportText(item.BAGIAN) || "-"}</td>
            <td>${normalizeReportText(item.PERIODE_THN) || "-"}</td>
            <td>${normalizeReportText(item.TIMELINE) || "-"}</td>
            <td>${normalizeReportText(item.RENCANA_ANGGARAN_KERJA) || "-"}</td>
            <td class="num">${reportRp(item.NOMINAL_ANGGARAN)}</td>
            <td class="num">${reportRp(item.NOMINAL_DIAJUKAN)}</td>
            <td class="num">${reportRp(item.REALISASI)}</td>
            <td class="num">${reportRp(item.EFISIENSI)}</td>
            <td><span class="report-status ${cls}">${work}</span></td>
            <td>${cair}</td>
            <td>${normalizeReportText(item.VENDOR) || "-"}</td>
          </tr>
        `;
      }).join("");
    }


    function printReport() {
      const source = document.querySelector("#laporan .report-wrap");
      if (!source) {
        alert("Konten Laporan Procurement tidak ditemukan.");
        return;
      }

      // Salin hanya isi report-wrap. Filter laporan dan kontrol aplikasi tidak dicetak.
      const clone = source.cloneNode(true);
      clone.querySelectorAll(".report-filter-top, .report-no-print, button, .report-print-summary").forEach(el => el.remove());

      // Ubah canvas Chart.js menjadi gambar agar grafik konsisten di jendela cetak.
      const sourceCanvases = source.querySelectorAll("canvas");
      const clonedCanvases = clone.querySelectorAll("canvas");
      sourceCanvases.forEach((canvas, index) => {
        const target = clonedCanvases[index];
        if (!target) return;
        try {
          const img = document.createElement("img");
          img.src = canvas.toDataURL("image/png", 1);
          img.alt = "Grafik laporan procurement";
          img.className = "report-print-chart-image";
          target.replaceWith(img);
        } catch (error) {
          target.replaceWith(document.createTextNode("Grafik tidak dapat dimuat."));
        }
      });

      // Pastikan tabel dan panel tidak terpotong oleh pembatas scroll aplikasi.
      clone.querySelectorAll(".report-table-wrap, .report-card, .report-body, .report-grid").forEach(el => {
        el.style.overflow = "visible";
        el.style.maxHeight = "none";
      });

      const printWindow = window.open("", "_blank");
      if (!printWindow) {
        alert("Jendela cetak diblokir browser. Izinkan pop-up untuk aplikasi ini, lalu klik Print Laporan kembali.");
        return;
      }

      // Bawa stylesheet aplikasi agar identitas visual, grafik, dan tabel tetap sama.
      const styleMarkup = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
        .map(el => el.outerHTML)
        .join("\n");

      const printCss = `
        <style id="report-print-overrides">
          @page { size: A4 landscape; margin: 7mm; }
          * { box-sizing: border-box !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          html, body { margin:0 !important; padding:0 !important; width:100% !important; min-width:0 !important; background:#fff !important; color:#172033 !important; }
          body { font-family:Arial,Helvetica,sans-serif !important; font-size:8pt !important; }
          .report-wrap { display:block !important; width:100% !important; max-width:none !important; min-width:0 !important; margin:0 !important; padding:0 !important; overflow:visible !important; }
          .report-main-hero { display:block !important; width:100% !important; margin:0 0 7px !important; padding:9px 11px !important; background:#f3f7fa !important; border:1px solid #aebdca !important; border-radius:5px !important; break-after:avoid-page !important; }
          .report-hero-grid { display:flex !important; justify-content:space-between !important; align-items:flex-start !important; gap:10px !important; }
          .report-kicker { display:block !important; color:#31566f !important; font-size:8pt !important; font-weight:700 !important; margin-bottom:4px !important; }
          .report-hero-title { color:#12324b !important; font-size:17pt !important; font-weight:800 !important; }
          .module-badge { display:inline-block !important; margin-top:4px !important; color:#334155 !important; font-size:7pt !important; }
          .report-hero-right, .report-hero-actions, .report-no-print, .report-filter-top, button { display:none !important; }
          .report-kpis { display:grid !important; grid-template-columns:repeat(6,minmax(0,1fr)) !important; gap:5px !important; margin:0 0 7px !important; }
          .report-kpi { min-width:0 !important; padding:7px !important; background:#f3f7fa !important; border:1px solid #cbd5e1 !important; border-radius:4px !important; break-inside:avoid-page !important; }
          .report-kpi-label, .report-kpi-foot { font-size:6.5pt !important; }
          .report-kpi-value { font-size:10pt !important; font-weight:800 !important; overflow-wrap:anywhere !important; }
          .report-grid { display:grid !important; grid-template-columns:repeat(12,minmax(0,1fr)) !important; gap:6px !important; width:100% !important; overflow:visible !important; }
          .report-span-12 { grid-column:span 12 !important; }
          .report-span-8 { grid-column:span 8 !important; }
          .report-span-7 { grid-column:span 7 !important; }
          .report-span-6 { grid-column:span 6 !important; }
          .report-span-5 { grid-column:span 5 !important; }
          .report-span-4 { grid-column:span 4 !important; }
          .report-span-3 { grid-column:span 3 !important; }
          .report-card { min-width:0 !important; margin:0 !important; padding:6px !important; background:#fff !important; border:1px solid #cbd5e1 !important; border-radius:4px !important; box-shadow:none !important; break-inside:avoid-page !important; }
          .report-head, .report-analysis-head { padding:5px !important; background:#eaf1f6 !important; border-bottom:1px solid #cbd5e1 !important; }
          .report-title, .report-analysis-title { font-size:8pt !important; font-weight:800 !important; }
          .report-subtitle, .report-analysis-subtitle { font-size:6.5pt !important; }
          .report-body { padding:5px !important; overflow:visible !important; }
          .report-table-wrap { width:100% !important; max-width:none !important; max-height:none !important; overflow:visible !important; }
          .report-table { width:100% !important; min-width:0 !important; table-layout:auto !important; border-collapse:collapse !important; font-size:6.2pt !important; }
          .report-table thead { display:table-header-group !important; }
          .report-table th { position:static !important; padding:4px 3px !important; background:#dce8f1 !important; color:#12324b !important; border:1px solid #9cabb8 !important; font-size:6.2pt !important; white-space:normal !important; line-height:1.2 !important; }
          .report-table td { padding:4px 3px !important; background:#fff !important; color:#172033 !important; border:1px solid #c4ced7 !important; font-size:6.2pt !important; white-space:normal !important; overflow-wrap:anywhere !important; line-height:1.2 !important; }
          .report-table tr { break-inside:avoid-page !important; page-break-inside:avoid !important; }
          .report-detail-card { grid-column:span 12 !important; break-inside:auto !important; page-break-inside:auto !important; }
          .report-detail-card .report-table { font-size:6pt !important; }
          .report-detail-card .report-table th, .report-detail-card .report-table td { font-size:6pt !important; }
          .report-print-chart-image { display:block !important; width:100% !important; max-width:100% !important; height:auto !important; max-height:145px !important; object-fit:contain !important; }
          .report-analysis { break-inside:avoid-page !important; }
          .report-icon { display:none !important; }
          @media screen {
            body { padding:12px !important; }
            body::before { content:"Pratinjau cetak — Laporan Procurement, A4 Landscape."; display:block; margin-bottom:10px; padding:8px; background:#eef7fb; color:#24516b; font-size:11px; }
          }
          @media print { body::before { display:none !important; } }
        </style>`;

      printWindow.document.open();
      printWindow.document.write(
        '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<title>Laporan Procurement</title>' + styleMarkup + printCss +
        '</head><body><main class="report-print-content">' + clone.outerHTML + '</main>' +
        '<script>window.addEventListener("load",function(){setTimeout(function(){window.focus();window.print();},650)});<\/script>' +
        '</body></html>'
      );
      printWindow.document.close();
    }

    async function exportReportExcel() {
      // Gunakan fungsi export yang sudah ada jika tersedia, tetapi
      // laporan tetap memakai filter Laporan sendiri.
      if (!reportFilteredData.length) {
        alert("Tidak ada data laporan untuk diexport.");
        return;
      }

      if (typeof ExcelJS === "undefined") {
        alert("Library ExcelJS belum tersedia. Gunakan tombol Export Excel utama.");
        return;
      }

      try {
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet("Laporan Procurement");

        ws.mergeCells("A1:M1");
        ws.getCell("A1").value = "LAPORAN PROCUREMENT";
        ws.getCell("A1").font = {bold:true,size:16,color:{argb:"FFFFFFFF"}};
        ws.getCell("A1").fill = {type:"pattern",pattern:"solid",fgColor:{argb:"FF0B1930"}};
        ws.getCell("A1").alignment = {horizontal:"center"};

        ws.mergeCells("A2:M2");
        ws.getCell("A2").value = "DIREKTORAT PENDIDIKAN & UNIT PENDIDIKAN";
        ws.getCell("A2").font = {bold:true,color:{argb:"FF19C7FF"}};
        ws.getCell("A2").alignment = {horizontal:"center"};

        const headers = [
          "NO","BIDANG","BAGIAN","PERIODE THN","TIMELINE",
          "RENCANA ANGGARAN KERJA","NOMINAL ANGGARAN","NOMINAL DIAJUKAN",
          "REALISASI","EFISIENSI","STATUS PEKERJAAN","STATUS PENCAIRAN","VENDOR"
        ];

        ws.addRow([]);
        const headerRow = ws.addRow(headers);

        headerRow.eachCell(cell => {
          cell.font = {bold:true,color:{argb:"FFFFFFFF"}};
          cell.fill = {type:"pattern",pattern:"solid",fgColor:{argb:"FF0B5C7A"}};
          cell.alignment = {horizontal:"center",vertical:"middle"};
          cell.border = {
            top:{style:"thin",color:{argb:"FF19C7FF"}},
            bottom:{style:"thin",color:{argb:"FF19C7FF"}},
            left:{style:"thin",color:{argb:"FF334155"}},
            right:{style:"thin",color:{argb:"FF334155"}}
          };
        });

        reportFilteredData.forEach((item,index) => {
          ws.addRow([
            index + 1,
            item.BIDANG || "",
            item.BAGIAN || "",
            item.PERIODE_THN || "",
            item.TIMELINE || "",
            item.RENCANA_ANGGARAN_KERJA || "",
            reportNum(item.NOMINAL_ANGGARAN),
            reportNum(item.NOMINAL_DIAJUKAN),
            reportNum(item.REALISASI),
            reportNum(item.EFISIENSI),
            item.STATUS_PEKERJAAN || "",
            item.STATUS_PENCAIRAN || "",
            item.VENDOR || ""
          ]);
        });

        const widths = [7,28,30,14,15,36,20,20,20,20,24,22,30];
        widths.forEach((w,i) => ws.getColumn(i+1).width = w);

        for (let r=5; r<=ws.rowCount; r++) {
          [7,8,9,10].forEach(c => {
            ws.getCell(r,c).numFmt = '"Rp" #,##0';
          });
        }

        ws.views = [{state:"frozen",ySplit:4}];
        ws.autoFilter = {from:"A4",to:"M4"};

        const buffer = await wb.xlsx.writeBuffer();
        const blob = new Blob([buffer], {
          type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        });

        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "Laporan_Procurement_" +
          new Date().toISOString().slice(0,10) + ".xlsx";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);

      } catch (err) {
        console.error("Export laporan gagal:", err);
        alert("Export laporan gagal: " + err.message);
      }
    }

    // Event Enter pada pencarian laporan
    document.addEventListener("DOMContentLoaded", function() {
      const search = document.getElementById("reportFilterSearch");
      if (search) {
        search.addEventListener("keyup", function(e) {
          if (e.key === "Enter") applyReportFilters();
        });
      }

      ["reportFilterPeriode","reportFilterMonthStart","reportFilterMonthEnd","reportFilterBidang","reportFilterBagian",
       "reportFilterLevel","reportFilterStatusWork","reportFilterStatusCair"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("change", () => {
          if (id === "reportFilterLevel") {
            ["reportFilterPeriode","reportFilterBidang","reportFilterBagian"].forEach(fid=>{const f=document.getElementById(fid);if(f)f.value="";});
            populateReportMonthOptions(); populateReportPeriodeOptions(); populateReportBidangOptions(); populateReportBagianOptions();
          }
          if (id === "reportFilterBidang") populateReportBagianOptions();
          applyReportFilters();
        });
      });

      populateReportPeriodeOptions();
      populateReportBidangOptions();
      populateReportBagianOptions();
      populateLevelFilterOptions("reportFilterLevel");
      populateLevelFilterOptions("annualFilterLevel");
      populateReportMonthOptions();
      ["reportFilterPeriode","reportFilterMonthStart","reportFilterMonthEnd","reportFilterBidang","reportFilterBagian","reportFilterStatusWork","reportFilterStatusCair","reportFilterSearch"].forEach(id=>{const el=document.getElementById(id);if(el)el.disabled=true;});
      populateAnnualMonthOptions();
      populateAnnualYearOptions();
      populateAnnualDimensionOptions();
      const annualLevel = document.getElementById("annualFilterLevel");
      if (annualLevel) annualLevel.addEventListener("change", () => {
        ["annualFilterStart","annualFilterEnd","annualFilterBidang","annualFilterBagian"].forEach(id=>{const el=document.getElementById(id);if(el)el.value="";});
        const ms=document.getElementById("annualFilterMonthStart"), me=document.getElementById("annualFilterMonthEnd");
        if(ms)ms.value="0"; if(me)me.value="11";
        populateAnnualMonthOptions(); populateAnnualYearOptions(); populateAnnualDimensionOptions();
        updateAnnualFilterSummary(); renderAnnualReport();
      });
      const annualBidang = document.getElementById("annualFilterBidang");
      if (annualBidang) annualBidang.addEventListener("change", () => {
        const bagian=document.getElementById("annualFilterBagian"); if(bagian)bagian.value="";
        populateAnnualDimensionOptions(); updateAnnualFilterSummary(); renderAnnualReport();
      });
      ["annualFilterBagian","annualFilterStart","annualFilterEnd","annualFilterMonthStart","annualFilterMonthEnd"].forEach(id=>{
        const el=document.getElementById(id);
        if(el) el.addEventListener("change", () => { updateAnnualFilterSummary(); renderAnnualReport(); });
      });
      updateAnnualFilterSummary();
      applyReportFilters();
    });

    // Authentication Login
    function handleLogin(e) {
      e.preventDefault();

      const username = document.getElementById("inputUsername").value.trim();
      const pwd = document.getElementById("inputPassword").value;
      const btn = document.getElementById("btnLogin");
      const errBox = document.getElementById("loginError");

      if (!username || !pwd) return;

      btn.disabled = true;
      btn.innerHTML = '<span class="login-button-content"><i class="fa-solid fa-circle-notch fa-spin"></i><span>Memverifikasi...</span></span>';
      errBox.classList.add("hidden");

      procurementApi("login", { password: pwd })
        .then(function(res) {
          btn.disabled = false;
          btn.innerHTML = '<span class="login-button-shine"></span><span class="login-button-content"><span>Masuk Sistem</span><i class="fa-solid fa-arrow-right"></i></span>';

          if (res && res.success && res.token) {
            sessionStorage.setItem("procurement_authenticated", "true");
            sessionStorage.setItem("procurement_username", username);
            sessionStorage.setItem("procurement_api_token", res.token);
            updateHeaderSessionInfo();
            document.getElementById("loginOverlay").classList.add("hidden");
            showPage('dashboard');
            loadAllData();
          } else {
            errBox.innerText = (res && res.message) || "Username atau password tidak valid.";
            errBox.classList.remove("hidden");
          }
        })
        .catch(function(err) {
          btn.disabled = false;
          btn.innerHTML = '<span class="login-button-shine"></span><span class="login-button-content"><span>Masuk Sistem</span><i class="fa-solid fa-arrow-right"></i></span>';
          errBox.innerText = "Error server: " + (err.message || "Terjadi kesalahan.");
          errBox.classList.remove("hidden");
        });
    }

    document.addEventListener("DOMContentLoaded", function() {
      const toggle = document.getElementById("togglePassword");
      const pwdInput = document.getElementById("inputPassword");

      if (toggle && pwdInput) {
        toggle.addEventListener("click", function() {
          const isPassword = pwdInput.type === "password";
          pwdInput.type = isPassword ? "text" : "password";
          toggle.innerHTML = isPassword
            ? '<i class="fa-solid fa-eye-slash"></i>'
            : '<i class="fa-solid fa-eye"></i>';
          toggle.setAttribute("aria-label", isPassword ? "Sembunyikan password" : "Tampilkan password");
        });
      }
    });

    function logout() {
      const cfg = getAppSettings();
      if (cfg.confirmLogout && !confirm("Yakin ingin keluar dari aplikasi?")) return;

      // Cabut token di backend, lalu hapus sesi lokal.
      const activeToken = getProcurementApiToken();
      if (activeToken) {
        procurementApi("logout", { token: activeToken }).catch(function(err) {
          console.warn("Logout API:", err);
        });
      }

      sessionStorage.removeItem("procurement_authenticated");
      sessionStorage.removeItem("procurement_api_token");
      sessionStorage.removeItem("procurement_username");

      // Kembalikan tampilan langsung ke halaman login,
      // tanpa reload agar tidak terjadi layar blank.
      const loginOverlay = document.getElementById("loginOverlay");
      const usernameInput = document.getElementById("inputUsername");
      const passwordInput = document.getElementById("inputPassword");
      const loginError = document.getElementById("loginError");
      const btnLogin = document.getElementById("btnLogin");

      if (usernameInput) usernameInput.value = "";
      if (passwordInput) passwordInput.value = "";
      if (loginError) loginError.classList.add("hidden");

      if (btnLogin) {
        btnLogin.disabled = false;
        btnLogin.innerHTML =
          '<span class="login-button-shine"></span>' +
          '<span class="login-button-content">' +
          '<span>Masuk Sistem</span>' +
          '<i class="fa-solid fa-arrow-right"></i>' +
          '</span>';
      }

      // Tampilkan overlay login kembali.
      if (loginOverlay) {
        loginOverlay.classList.remove("hidden");

        // Animasi masuk ulang supaya terasa seperti kembali ke halaman login.
        loginOverlay.style.animation = "none";
        void loginOverlay.offsetWidth;
        loginOverlay.style.animation = "";

        setTimeout(function() {
          if (usernameInput) usernameInput.focus();
        }, 350);
      }

      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    // Load Data dari Apps Script
    function loadAllData() {
      procurementApi("getData", { token: getProcurementApiToken() })
        .then(function(data) {
          // Pastikan hasil server selalu menjadi Array.
          rawData = Array.isArray(data) ? data : [];

          // Refresh opsi Level setelah data terbaru masuk.
          populateDataProcurementFilters();

          // Dashboard dan Data Procurement menggunakan dataset filter
          // masing-masing. Keduanya wajib dijalankan setelah data masuk.
          applyDashboardFilters();
          applyProcurementFilters();
          populateReportPeriodeOptions();
          populateReportBagianOptions();
          populateLevelFilterOptions("reportFilterLevel");
          populateLevelFilterOptions("annualFilterLevel");
          populateReportPeriodeOptions(); populateReportBidangOptions(); populateReportBagianOptions(); populateReportMonthOptions();
          populateAnnualMonthOptions(); populateAnnualYearOptions(); populateAnnualDimensionOptions();
          applyReportFilters();
          renderAnnualReport();
          updateSettingsDatabaseInfo();
          const lastEl = document.getElementById("settingLastLoad");
          if (lastEl) lastEl.textContent =
            "Terakhir dimuat: " + new Date().toLocaleString("id-ID");
        })
        .catch(function(err) {
          console.error("Gagal memuat data procurement:", err);

          const message = err && err.message
            ? err.message
            : "Terjadi kesalahan yang tidak diketahui.";

          // Jika token sudah kedaluwarsa/tidak valid, keluarkan sesi lokal.
          if (/sesi login berakhir|token.*tidak valid/i.test(message)) {
            sessionStorage.removeItem("procurement_authenticated");
            sessionStorage.removeItem("procurement_api_token");
            sessionStorage.removeItem("procurement_username");

            const loginOverlay = document.getElementById("loginOverlay");
            if (loginOverlay) loginOverlay.classList.remove("hidden");

            alert("Sesi login telah berakhir. Silakan login kembali.");
            return;
          }

          alert("Gagal memuat data: " + message);
        });
    }

    function dashboardRowsForLevel(level = "") {
      const source = Array.isArray(rawData) ? rawData : [];
      const selectedLevel = String(level || "").trim().toUpperCase();
      if (!selectedLevel) return source;
      if (selectedLevel === "YAYASAN") return source.filter(isYayasanRecord);
      return source.filter(item =>
        String(item?.LEVEL || "").trim().toUpperCase() === selectedLevel
      );
    }

    function dashboardRowsForLevels(levels = []) {
      if (!levels.length) return Array.isArray(rawData) ? rawData : [];
      const selectedLevels = new Set(levels.map(level => level.toUpperCase()));
      return (Array.isArray(rawData) ? rawData : []).filter(item => {
        const level = String(item?.LEVEL || "").trim().toUpperCase();
        return (selectedLevels.has("YAYASAN") && isYayasanRecord(item)) ||
          selectedLevels.has(level);
      });
    }

    function getDashboardFilterValues(id) {
      const select = document.getElementById(id);
      if (!select || !select.options.length) return dashboardFilterSelections[id] || [];
      const selected = [...select.options].filter(option => option.selected).map(option => option.value);
      dashboardFilterSelections[id] = selected;
      return selected;
    }

    function setDashboardFilterValues(id, values) {
      dashboardFilterSelections[id] = [...new Set(values || [])];
      const select = document.getElementById(id);
      if (select) {
        [...select.options].forEach(option => {
          option.selected = dashboardFilterSelections[id].includes(option.value);
        });
      }
      updateDashboardFilterTrigger(id);
    }

    function updateDashboardFilterTrigger(id) {
      const select = document.getElementById(id);
      const trigger = document.getElementById(`${id}Trigger`);
      if (!select || !trigger) return;
      const selectedOptions = [...select.options].filter(option => option.selected);
      const label = trigger.querySelector("span");
      if (!label) return;
      if (!selectedOptions.length) {
        label.textContent = trigger.dataset.placeholder || "Semua";
      } else if (selectedOptions.length === 1) {
        label.textContent = selectedOptions[0].textContent;
      } else {
        label.textContent = `${selectedOptions.length} dipilih`;
      }
      trigger.classList.toggle("has-selection", selectedOptions.length > 0);
    }

    function setDashboardFilterOptions(select, defaultLabel, values, currentValues) {
      if (!select) return;
      const selectedValues = (Array.isArray(currentValues) ? currentValues : [])
        .filter(value => values.includes(value));
      select.innerHTML = "";
      values.forEach(value => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        option.selected = selectedValues.includes(value);
        select.appendChild(option);
      });
      dashboardFilterSelections[select.id] = selectedValues;

      const menu = document.getElementById(`${select.id}Menu`);
      if (menu) {
        menu.innerHTML = values.length
          ? values.map(value => {
              const safeValue = escapeDashboardHtml(value);
              const checked = selectedValues.includes(value) ? " checked" : "";
              return `<label class="dashboard-filter-option"><input type="checkbox" value="${safeValue}"${checked} onchange="updateDashboardFilterSelection('${select.id}', this.value, this.checked)"><span>${safeValue}</span></label>`;
            }).join("")
          : '<div class="dashboard-filter-empty">Tidak ada pilihan</div>';
      }
      const trigger = document.getElementById(`${select.id}Trigger`);
      if (trigger) trigger.dataset.placeholder = defaultLabel;
      updateDashboardFilterTrigger(select.id);
    }

    function toggleDashboardFilterMenu(id) {
      const menu = document.getElementById(`${id}Menu`);
      const trigger = document.getElementById(`${id}Trigger`);
      if (!menu || !trigger) return;
      const shouldOpen = menu.hidden;
      document.querySelectorAll(".dashboard-filter-menu").forEach(otherMenu => {
        otherMenu.hidden = true;
      });
      document.querySelectorAll(".dashboard-filter-trigger").forEach(otherTrigger => {
        otherTrigger.setAttribute("aria-expanded", "false");
      });
      menu.hidden = !shouldOpen;
      trigger.setAttribute("aria-expanded", String(shouldOpen));
    }

    function updateDashboardFilterSelection(id, value, checked) {
      const current = getDashboardFilterValues(id);
      const next = checked ? [...current, value] : current.filter(item => item !== value);
      setDashboardFilterValues(id, next);
      applyDashboardFilters();
    }

    function populateDashboardFilterOptions() {
      const levelEl = document.getElementById("filterLevel");
      const bidangEl = document.getElementById("filterBidang");
      const bagianEl = document.getElementById("filterBagian");
      const periodEl = document.getElementById("filterPeriodeThn");
      const keteranganEl = document.getElementById("filterKeterangan");
      if (!levelEl || !bidangEl || !bagianEl || !periodEl || !keteranganEl) return;

      const current = {
        level: getDashboardFilterValues("filterLevel"),
        period: getDashboardFilterValues("filterPeriodeThn"),
        bidang: getDashboardFilterValues("filterBidang"),
        bagian: getDashboardFilterValues("filterBagian"),
        work: getDashboardFilterValues("filterStatusPekerjaan"),
        payment: getDashboardFilterValues("filterStatusPencairan"),
        keterangan: getDashboardFilterValues("filterKeterangan")
      };
      const levels = new Set([
        "DIREKTORAT PENDIDIKAN",
        "DIREKTORAT PENGELOLA WAQAF PRODUKTIF",
        "YAYASAN"
      ]);
      (Array.isArray(rawData) ? rawData : []).forEach(item => {
        const level = String(item?.LEVEL || "").trim();
        if (level) levels.add(level);
      });
      if ((Array.isArray(rawData) ? rawData : []).some(isYayasanRecord)) levels.add("YAYASAN");

      const sortedLevels = [...levels].sort((a, b) => a.localeCompare(b, "id"));
      setDashboardFilterOptions(levelEl, "Semua Level", sortedLevels, current.level);

      const levelRows = dashboardRowsForLevels(getDashboardFilterValues("filterLevel"));
      const bidangValues = [...new Set(levelRows.map(item => String(item?.BIDANG || "").trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "id"));
      setDashboardFilterOptions(bidangEl, "Semua Bidang", bidangValues, current.bidang);

      const bidangRows = levelRows.filter(item =>
        !getDashboardFilterValues("filterBidang").length ||
        getDashboardFilterValues("filterBidang").includes(String(item?.BIDANG || "").trim())
      );
      const bagianValues = [...new Set(bidangRows.map(item => String(item?.BAGIAN || "").trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "id"));
      setDashboardFilterOptions(bagianEl, "Semua Bagian", bagianValues, current.bagian);

      const periods = [...new Set(levelRows.map(item => String(item?.PERIODE_THN || "").trim()).filter(Boolean))]
        .sort((a, b) => {
          const yearA = Number((a.match(/\d{4}/) || ["0"])[0]);
          const yearB = Number((b.match(/\d{4}/) || ["0"])[0]);
          return yearA - yearB || a.localeCompare(b, "id", { numeric: true });
        });
      setDashboardFilterOptions(periodEl, "Semua Periode Thn", periods, current.period);

      const keteranganValues = [...new Set(levelRows.map(item => String(item?.KETERANGAN || "").trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "id"));
      setDashboardFilterOptions(keteranganEl, "Semua Ket", keteranganValues, current.keterangan);

      const workValues = [...new Set(levelRows.map(item => String(item?.STATUS_PEKERJAAN || "").trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "id"));
      setDashboardFilterOptions(
        document.getElementById("filterStatusPekerjaan"),
        "Semua Status Pekerjaan",
        workValues,
        current.work
      );
      const paymentValues = [...new Set(levelRows.map(item => String(item?.STATUS_PENCAIRAN || "").trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "id"));
      setDashboardFilterOptions(
        document.getElementById("filterStatusPencairan"),
        "Semua Status Pencairan",
        paymentValues,
        current.payment
      );
    }

    function onDashboardLevelChange() {
      applyDashboardFilters();
    }

    // =====================================================
    // FORM INPUT — LEVEL -> BIDANG -> BAGIAN -> PERIODE -> KATEGORI
    // =====================================================

    function getCategoriesFromDatabase(level) {
      const values = new Set();

      (rawData || []).forEach(item => {
        const itemLevel = String(item.LEVEL || "").trim().toUpperCase();
        const kategori = String(item.KATEGORI || "").trim();

        if (kategori && itemLevel === String(level || "").trim().toUpperCase()) {
          values.add(kategori);
        }
      });

      if (values.size === 0) {
        (kategoriFallbackByLevel[level] || []).forEach(k => values.add(k));
      }

      return [...values];
    }

    function updateLevelDependentFields(selected = {}) {
      const levelEl = document.getElementById("formLevel");
      const bidangEl = document.getElementById("formBidang");
      const bagianEl = document.getElementById("formBagian");
      const periodeEl = document.getElementById("formPeriodeThn");
      const kategoriEl = document.getElementById("formKategori");
      const level = String(levelEl?.value || "").trim();

      if (!level) {
        bidangEl.innerHTML = '<option value="">-- Pilih Level Terlebih Dahulu --</option>';
        bagianEl.innerHTML = '<option value="">-- Pilih Bidang Terlebih Dahulu --</option>';
        periodeEl.innerHTML = '<option value="">-- Pilih Level Terlebih Dahulu --</option>';
        periodeEl.disabled = true;
        kategoriEl.innerHTML = '<option value="">-- Pilih Level Terlebih Dahulu --</option>';
        return;
      }

      bidangEl.innerHTML = '<option value="">-- Pilih Bidang --</option>';
      (bidangByLevel[level] || []).forEach(bidang => {
        const opt = document.createElement("option");
        opt.value = bidang;
        opt.textContent = bidang;
        if (bidang === selected.bidang) opt.selected = true;
        bidangEl.appendChild(opt);
      });

      updateBagianOptions(selected.bagian || "");

      periodeEl.innerHTML = '<option value="">-- Pilih Periode Thn --</option>';
      (periodeByLevel[level] || []).forEach(period => {
        const opt = document.createElement("option");
        opt.value = period;
        opt.textContent = period;
        if (period === selected.periode) opt.selected = true;
        periodeEl.appendChild(opt);
      });
      periodeEl.disabled = false;

      kategoriEl.innerHTML = '<option value="">-- Pilih Kategori --</option>';
      getCategoriesFromDatabase(level).forEach(kategori => {
        const opt = document.createElement("option");
        opt.value = kategori;
        opt.textContent = kategori;
        if (kategori === selected.kategori) opt.selected = true;
        kategoriEl.appendChild(opt);
      });
    }

    // Update Dropdown Bagian di Form Input berdasarkan Bidang yang dipilih
    function updateBagianOptions(selectedBagianVal = "") {
      const selectedBidang = document.getElementById("formBidang").value;
      const selectBagian = document.getElementById("formBagian");
      selectBagian.innerHTML = '<option value="">-- Pilih Bagian --</option>';

      if (bagianByBidang[selectedBidang]) {
        bagianByBidang[selectedBidang].forEach(b => {
          const opt = document.createElement("option");
          opt.value = b;
          opt.textContent = b;
          if (b === selectedBagianVal) opt.selected = true;
          selectBagian.appendChild(opt);
        });
      }
    }

    // =====================================================
    // FILTER DASHBOARD
    // Hanya memengaruhi KPI + semua grafik Dashboard
    // =====================================================
    function updateDashboardPeriodBadge() {
      const badge = document.getElementById("dashboardPeriodBadgeText");
      if (!badge) return;
      const values = getDashboardFilterValues("filterPeriodeThn");
      badge.textContent = values.length ? values.join(", ") : "Semua Periode";
    }

    
    // =====================================================
    // DASHBOARD: TRANSAKSI TERBARU
    // =====================================================
    function escapeDashboardHtml(value) {
      return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }

    function dashboardDateValue(d) {
      return d.TANGGAL_PENCAIRAN || d.TANGGAL_PPA || d.TGL_SELESAI_PEKERJAAN || d.TIMELINE || "";
    }

    function dashboardDateText(v) {
      if (!v) return "-";

      const s = String(v).trim();
      let dt = null;

      // ISO / yyyy-mm-dd
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
        const p = s.substring(0,10).split("-");
        return `${p[2]}/${p[1]}/${p[0]}`;
      }

      // dd-mm-yyyy / dd/mm/yyyy
      const m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
      if (m) {
        return `${String(m[1]).padStart(2,"0")}/${String(m[2]).padStart(2,"0")}/${m[3]}`;
      }

      dt = new Date(s);
      if (!isNaN(dt.getTime())) {
        return `${String(dt.getDate()).padStart(2,"0")}/${String(dt.getMonth()+1).padStart(2,"0")}/${dt.getFullYear()}`;
      }

      return s;
    }


    function renderProcurementDistributionAndLatest() {
      const mapTotalEl = document.getElementById("mapTotalProcurement");
      const locationList = document.getElementById("procurementLocationList");
      const latestBody = document.getElementById("dashboardLatestProcurement");
      const mapLabels = document.getElementById("procurementMapLabels");

      const data = Array.isArray(dashboardFilteredData) ? dashboardFilteredData : [];

      if (mapTotalEl) mapTotalEl.textContent = data.length.toLocaleString("id-ID");

      // Agregasi sebaran berdasarkan BAGIAN. Jika tersedia, lokasi geografis
      // hanya ditampilkan sebagai label; dataset saat ini tidak menyediakan koordinat.
      const groups = {};
      data.forEach(item => {
        const key = String(
          item.BAGIAN ||
          item.SUB_BAGIAN ||
          item.PROVINSI ||
          item.KOTA ||
          "Tanpa Bagian"
        ).trim() || "Tanpa Bagian";

        if (!groups[key]) {
          groups[key] = {name:key, count:0, budget:0, realization:0};
        }

        groups[key].count += 1;
        groups[key].budget += Number(item.NOMINAL_ANGGARAN || 0);
        groups[key].realization += Number(item.REALISASI || 0);
      });

      const groupRows = Object.values(groups)
        .sort((a,b) => b.count - a.count || b.budget - a.budget)
        .slice(0,6);

      if (locationList) {
        if (!groupRows.length) {
          locationList.innerHTML = '<div class="location-empty">Belum ada data pengadaan.</div>';
        } else {
          const maxCount = Math.max(...groupRows.map(x => x.count), 1);
          locationList.innerHTML = groupRows.map(g => {
            const pct = Math.max(8, Math.round((g.count / maxCount) * 100));
            const realPct = g.budget > 0 ? Math.min(100, (g.realization / g.budget) * 100) : 0;
            return `
              <div class="location-item">
                <div class="location-item-top">
                  <span class="location-item-name" title="${escapeDashboardHtml(g.name)}">${escapeDashboardHtml(g.name)}</span>
                  <span class="location-item-count">${g.count}</span>
                </div>
                <div class="location-item-bar"><span style="width:${pct}%"></span></div>
                <div class="location-item-meta">
                  <span>${formatRupiah(g.budget)}</span>
                  <span>${realPct.toFixed(0)}%</span>
                </div>
              </div>`;
          }).join("");
        }
      }

      // Label peta dibuat dari enam kelompok teratas. Posisi bersifat ilustratif,
      // karena data procurement saat ini tidak memuat latitude/longitude.
      if (mapLabels) {
        const positions = [
          {left:16, top:42},
          {left:29, top:74},
          {left:49, top:39},
          {left:61, top:48},
          {left:68, top:67},
          {left:84, top:52}
        ];

        mapLabels.innerHTML = groupRows.map((g, i) => {
          const pos = positions[i] || positions[positions.length - 1];
          const pct = g.budget > 0 ? Math.min(100, Math.round((g.realization / g.budget) * 100)) : 0;
          return `
            <div class="procurement-map-label"
                 style="left:${pos.left}%;top:${pos.top}%"
                 title="${escapeDashboardHtml(g.name)}">
              <strong>${escapeDashboardHtml(g.name)}</strong>
              <span>${g.count} pengadaan</span>
              <b>${pct}% realisasi</b>
            </div>`;
        }).join("");
      }

      // Tabel utama: utamakan pekerjaan PROGRES/PROSES atau pencairan PROSES.
      // Jika tidak ada pada filter aktif, tampilkan 10 pengadaan dengan anggaran terbesar.
      if (latestBody) {
        const noteEl = document.getElementById("dashboardLatestProcurementNote");
        const normStatus = value => String(value ?? "").trim().toUpperCase().replace(/\s+/g, " ");
        const workProgressStatuses = new Set(["PROGRES", "PROGRESS", "PROSES", "PROSES PENCAIRAN HARGA"]);

        // NOMINAL_ANGGARAN pada sumber dapat berupa angka atau teks format Indonesia.
        const parseDashboardNominal = value => {
          if (typeof value === "number") return Number.isFinite(value) ? value : 0;
          let raw = String(value ?? "").trim();
          if (!raw) return 0;
          raw = raw.replace(/rp/gi, "").replace(/\s/g, "").replace(/[^0-9,.-]/g, "");
          if (raw.includes(".") && raw.includes(",")) {
            raw = raw.replace(/\./g, "").replace(",", ".");
          } else if (raw.includes(",")) {
            raw = raw.replace(",", ".");
          } else if ((raw.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(raw)) {
            raw = raw.replace(/\./g, "");
          }
          const parsed = Number(raw);
          return Number.isFinite(parsed) ? parsed : 0;
        };

        const monitoringRows = [...data].filter(d => {
          const work = normStatus(d.STATUS_PEKERJAAN);
          const payment = normStatus(d.STATUS_PENCAIRAN);
          return workProgressStatuses.has(work) || payment === "PROSES";
        }).sort((a,b) => {
          const dateValue = d => {
            const raw = d.TANGGAL_PPA || d.TGL_PPA || "";
            const text = String(raw).trim();
            if (/^\d{4}-\d{2}-\d{2}/.test(text)) return new Date(text.substring(0,10)).getTime() || 0;
            const match = text.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
            if (match) return new Date(Number(match[3]), Number(match[2])-1, Number(match[1])).getTime() || 0;
            const parsed = new Date(text).getTime();
            return Number.isFinite(parsed) ? parsed : 0;
          };
          return dateValue(b) - dateValue(a);
        });

        const fallbackMode = monitoringRows.length === 0;
        const rows = fallbackMode
          ? [...data].sort((a,b) => parseDashboardNominal(b.NOMINAL_ANGGARAN) - parseDashboardNominal(a.NOMINAL_ANGGARAN)).slice(0,10)
          : monitoringRows;

        if (noteEl) {
          noteEl.textContent = fallbackMode
            ? "Tidak ada pekerjaan PROGRES/PROSES atau pencairan PROSES pada filter aktif — menampilkan 10 pengadaan dengan nominal anggaran terbesar."
            : "Menampilkan pekerjaan PROGRES/PROSES atau transaksi dengan pencairan masih PROSES.";
        }

        if (!rows.length) {
          latestBody.innerHTML = '<tr><td colspan="9" class="latest-empty"><i class="fa-regular fa-folder-open"></i><span>Belum ada data pengadaan pada filter aktif.</span></td></tr>';
        } else {
          const pick = (d, keys, fallback = "-") => {
            for (const key of keys) {
              if (d[key] !== undefined && d[key] !== null && String(d[key]).trim() !== "") return d[key];
            }
            return fallback;
          };
          latestBody.innerHTML = rows.map(d => {
            const id = pick(d, ["ID", "ID_PRC", "ID_PR", "PRC_ID"]);
            const tglPpa = pick(d, ["TGL_PPA", "TANGGAL_PPA", "TGL PPA"]);
            const bidang = pick(d, ["BIDANG"]);
            const subBagian = pick(d, ["SUB_BAGIAN", "SUB BAGIAN", "BAGIAN"]);
            const rencana = pick(d, ["RENCANA_ANGGARAN_KERJA", "RENCANA_ANGGARAN", "RENCANA_KERJA", "NAMA_PENGADAAN", "URAIAN_PENGADAAN", "NAMA_BARANG"]);
            const anggaran = parseDashboardNominal(d.NOMINAL_ANGGARAN);
            const realisasi = parseDashboardNominal(d.REALISASI);
            const statusPekerjaan = pick(d, ["STATUS_PEKERJAAN"]);
            const statusPencairan = pick(d, ["STATUS_PENCAIRAN"]);
            const workClass = workProgressStatuses.has(normStatus(statusPekerjaan)) ? "progres" : (fallbackMode ? "" : "done");
            const paymentClass = normStatus(statusPencairan) === "PROSES" ? "proses" : (fallbackMode ? "" : "cair");
            return `<tr${fallbackMode ? ' class="latest-fallback-row"' : ""}>
              <td class="latest-id" title="${escapeDashboardHtml(id)}">${escapeDashboardHtml(id)}</td>
              <td class="latest-date">${escapeDashboardHtml(dashboardDateText(tglPpa))}</td>
              <td title="${escapeDashboardHtml(bidang)}">${escapeDashboardHtml(bidang)}</td>
              <td title="${escapeDashboardHtml(subBagian)}">${escapeDashboardHtml(subBagian)}</td>
              <td class="latest-plan" title="${escapeDashboardHtml(rencana)}">${escapeDashboardHtml(rencana)}</td>
              <td class="latest-money">${escapeDashboardHtml(formatRupiah(anggaran))}</td>
              <td class="latest-money latest-real">${escapeDashboardHtml(formatRupiah(realisasi))}</td>
              <td>${statusPekerjaan === "-" ? "-" : `<span class="latest-status ${workClass}">${escapeDashboardHtml(statusPekerjaan)}</span>`}</td>
              <td>${statusPencairan === "-" ? "-" : `<span class="latest-status ${paymentClass}">${escapeDashboardHtml(statusPencairan)}</span>`}</td>
            </tr>`;
          }).join("");
        }
      }
    }

    function renderDashboardTransactions() {
      const tbody = document.getElementById("dashboardRecentTransactions");
      if (!tbody) return;

      // Panel ini memang khusus menampilkan pekerjaan yang masih PROGRESS/PROSES.
      const progressStatuses = new Set([
        "PROGRES",
        "PROGRESS",
        "PROSES",
        "PROSES PENCAIRAN HARGA"
      ]);

      const rows = [...dashboardFilteredData]
        .filter(d => progressStatuses.has(String(d.STATUS_PEKERJAAN || "").trim().toUpperCase()))
        .sort((a,b) => {
          const da = new Date(a.TGL_SELESAI_PEKERJAAN || a.TANGGAL_PPA || dashboardDateValue(a));
          const db = new Date(b.TGL_SELESAI_PEKERJAAN || b.TANGGAL_PPA || dashboardDateValue(b));
          return (isNaN(db) ? 0 : db.getTime()) - (isNaN(da) ? 0 : da.getTime());
        })
        .slice(0, 5);

      if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="11" class="transaction-empty">Tidak ada pengadaan dengan status PROGRESS pada filter aktif.</td></tr>';
        return;
      }

      const money = value => formatRupiah(Number(value || 0));
      const dateText = value => value ? dashboardDateText(value) : "-";

      tbody.innerHTML = rows.map((d, i) => {
        const bidang = d.BIDANG || "-";
        const bagian = d.BAGIAN || d.SUB_BAGIAN || "-";
        const timeline = d.TIMELINE || "-";
        const rencana =
          d.RENCANA_ANGGARAN_KERJA ||
          d.RENCANA_ANGGARAN ||
          d.RENCANA_KERJA ||
          d.NAMA_PENGADAAN ||
          d.URAIAN_PENGADAAN ||
          d.NAMA_BARANG ||
          "-";
        const anggaran = Number(d.NOMINAL_ANGGARAN || 0);
        const diajukan = Number(d.NOMINAL_DIAJUKAN || 0);
        const realisasi = Number(d.REALISASI || 0);
        const efisiensi = (d.EFISIENSI === "" || d.EFISIENSI == null)
          ? anggaran - realisasi
          : Number(d.EFISIENSI || 0);
        const status = String(d.STATUS_PEKERJAAN || "PROGRESS").trim().toUpperCase();
        const selesai = d.TGL_SELESAI_PEKERJAAN || d.TGL_SELESAI || "";

        return `
          <tr>
            <td>${i + 1}</td>
            <td>${escapeDashboardHtml(bidang)}</td>
            <td>${escapeDashboardHtml(bagian)}</td>
            <td>${escapeDashboardHtml(timeline)}</td>
            <td class="tx-plan" title="${escapeDashboardHtml(rencana)}">${escapeDashboardHtml(rencana)}</td>
            <td class="tx-money">${escapeDashboardHtml(money(anggaran))}</td>
            <td class="tx-money tx-ppa">${escapeDashboardHtml(money(diajukan))}</td>
            <td class="tx-money tx-real">${escapeDashboardHtml(money(realisasi))}</td>
            <td class="tx-money tx-eff">${escapeDashboardHtml(money(efisiensi))}</td>
            <td><span class="tx-status progres">${escapeDashboardHtml(status === "PROGRES" ? "PROGRESS" : status)}</span></td>
            <td>${escapeDashboardHtml(dateText(selesai))}</td>
          </tr>`;
      }).join("");
    }

    function printDashboardA4() {
      const body = document.body;
      const dashboard = document.getElementById("dashboard");
      if (!dashboard) return;

      body.classList.add("printing-dashboard");
      dashboard.classList.add("print-dashboard-active");

      // Beri waktu Chart.js menyelesaikan layout sebelum browser mencetak.
      requestAnimationFrame(() => {
        setTimeout(() => {
          window.print();
          setTimeout(() => {
            body.classList.remove("printing-dashboard");
            dashboard.classList.remove("print-dashboard-active");
          }, 500);
        }, 120);
      });
    }

    function downloadDashboardReport() {
      try {
        window.print();
      } catch (e) {
        alert("Laporan siap dicetak / disimpan sebagai PDF melalui menu Print browser.");
      }
    }

    function applyDashboardFilters() {
      const el = id => document.getElementById(id);

      populateDashboardFilterOptions();
      const fLevel = getDashboardFilterValues("filterLevel");
      const fBidang = getDashboardFilterValues("filterBidang");
      const fBagian = getDashboardFilterValues("filterBagian");
      const fStatusWork = getDashboardFilterValues("filterStatusPekerjaan");
      const fStatusCair = getDashboardFilterValues("filterStatusPencairan");
      const fPeriodeThn = getDashboardFilterValues("filterPeriodeThn");
      const fKeterangan = getDashboardFilterValues("filterKeterangan");

      const dashboardBaseData = dashboardRowsForLevels(fLevel);
      const matchesSelection = (selected, value, caseInsensitive = false) => {
        if (!selected.length) return true;
        const normalized = String(value || "").trim();
        return selected.some(item => caseInsensitive
          ? item.toUpperCase() === normalized.toUpperCase()
          : item === normalized);
      };

      updateDashboardPeriodBadge();

      dashboardFilteredData = dashboardBaseData.filter(item => {
        return (
          matchesSelection(fBidang, item.BIDANG) &&
          matchesSelection(fBagian, item.BAGIAN) &&
          matchesSelection(fStatusWork, item.STATUS_PEKERJAAN, true) &&
          matchesSelection(fStatusCair, item.STATUS_PENCAIRAN, true) &&
          matchesSelection(fPeriodeThn, item.PERIODE_THN) &&
          matchesSelection(fKeterangan, item.KETERANGAN)
        );
      });

      // Grafik tren tetap menggunakan data dengan filter lain aktif,
      // tetapi tidak dipengaruhi filter periode utama.
      dashboardFilteredDataTanpaPeriode = dashboardBaseData.filter(item => {
        return (
          matchesSelection(fBidang, item.BIDANG) &&
          matchesSelection(fBagian, item.BAGIAN) &&
          matchesSelection(fStatusWork, item.STATUS_PEKERJAAN, true) &&
          matchesSelection(fStatusCair, item.STATUS_PENCAIRAN, true) &&
          matchesSelection(fKeterangan, item.KETERANGAN)
        );
      });

      const countEl = document.getElementById("dashboardDataCount");
      if (countEl) {
        countEl.textContent =
          dashboardFilteredData.length.toLocaleString("id-ID") + " Data";
      }

      renderKPIs();
      renderExecutiveInsight?.();
      renderCharts();
      renderAdditionalDashboardCharts();
      renderChartRealisasiBulanan();
      renderDashboardTransactions();
      renderProcurementDistributionAndLatest();
    }

    // =====================================================
    // FILTER DATA PROCUREMENT
    // Hanya memengaruhi tabel + Export Excel
    // =====================================================
    function applyProcurementFilters() {
      const el = id => document.getElementById(id);

      populateDataProcurementFilters();
      const fBidang = getProcurementFilterValues("dataFilterBidang");
      const fPeriode = getProcurementFilterValues("dataFilterPeriodeThn");
      const fBagian = getProcurementFilterValues("dataFilterBagian");
      const fLevel = getProcurementFilterValues("dataFilterLevel");
      const search = (el("searchTable")?.value || "").toLowerCase().trim();

      // MULTI-KRITERIA SEARCH:
      // Contoh: "buku, seragam, kopasana" akan mencari data
      // yang mengandung SALAH SATU dari kriteria tersebut (OR).
      // Bisa juga memakai pemisah ; atau Enter.
      const searchTerms = search
        .split(/[,;\n]+/)
        .map(term => term.trim())
        .filter(Boolean);

      procurementFilteredData = rawData.filter(item => {
        const matches = (selected, value, caseInsensitive = false) => {
          if (!selected.length) return true;
          const normalized = String(value || "").trim();
          return selected.some(option => caseInsensitive
            ? option.toUpperCase() === normalized.toUpperCase()
            : option === normalized);
        };
        const matchLevel = !fLevel.length || fLevel.some(level =>
          level.toUpperCase() === "YAYASAN"
            ? isYayasanRecord(item)
            : String(item.LEVEL || "").trim().toUpperCase() === level.toUpperCase()
        );

        // GLOBAL SEARCH:
        // Mencari kata yang diketik pada SEMUA FIELD/KOLOM
        // yang terdapat di setiap object data procurement.
        // Jadi bukan hanya Vendor, Bagian, Rencana Anggaran Kerja,
        // Bidang, Periode, atau Keterangan.
        const textSearch = Object.entries(item)
          .map(([key, value]) => {
            // Abaikan nilai fungsi/object kompleks yang tidak relevan.
            // Nilai primitive tetap ikut dicari, termasuk angka dan tanggal.
            if (value === null || value === undefined) return "";
            if (typeof value === "object") {
              try {
                return JSON.stringify(value);
              } catch (e) {
                return String(value);
              }
            }
            return String(value);
          })
          .join(" ")
          .toLowerCase();

        // Cukup salah satu kata/kriteria ditemukan pada data (OR).
        // Contoh: buku, seragam -> tampilkan data yang mengandung
        // "buku" ATAU "seragam".
        const matchSearch =
          searchTerms.length === 0 ||
          searchTerms.some(term => textSearch.includes(term));

        return (
          matches(fBidang, item.BIDANG) &&
          matches(fPeriode, item.PERIODE_THN) &&
          matches(fBagian, item.BAGIAN) &&
          matchLevel &&
          matchSearch
        );
      });

      renderTable();
    }

    // Alias kompatibilitas untuk kode lama.
    // Dashboard tetap menggunakan filter Dashboard saja.
    function applyFilters() {
      applyDashboardFilters();
    }

    function resetDashboardFilters() {
      const ids = [
        "filterLevel",
        "filterBidang",
        "filterBagian",
        "filterStatusPekerjaan",
        "filterStatusPencairan",
        "filterPeriodeThn",
        "filterKeterangan",
        "filterPeriodePendidikan",
        "trendDashboardYearFilter"
      ];

      ids.forEach(id => {
        if (id.startsWith("filter") && id !== "filterPeriodePendidikan") {
          setDashboardFilterValues(id, []);
        } else {
          const el = document.getElementById(id);
          if (el) el.value = "";
        }
      });

      const pendidikanPeriod = document.getElementById("filterPeriodePendidikan");
      if (pendidikanPeriod) pendidikanPeriod.value = "";

      applyDashboardFilters();
    }

    function resetProcurementFilters() {
      ["dataFilterBidang", "dataFilterPeriodeThn", "dataFilterBagian", "dataFilterLevel"]
        .forEach(id => setProcurementFilterValues(id, []));
      const search = document.getElementById("searchTable");
      if (search) search.value = "";
      populateDataProcurementFilters();
      applyProcurementFilters();
    }

    function getProcurementFilterValues(id) {
      const select = document.getElementById(id);
      if (!select || !select.options.length) return procurementFilterSelections[id] || [];
      const selected = [...select.options].filter(option => option.selected).map(option => option.value);
      procurementFilterSelections[id] = selected;
      return selected;
    }

    function setProcurementFilterValues(id, values) {
      procurementFilterSelections[id] = [...new Set(values || [])];
      const select = document.getElementById(id);
      if (select) {
        [...select.options].forEach(option => {
          option.selected = procurementFilterSelections[id].includes(option.value);
        });
      }
      updateProcurementFilterTrigger(id);
    }

    function updateProcurementFilterTrigger(id) {
      const select = document.getElementById(id);
      const trigger = document.getElementById(`${id}Trigger`);
      if (!select || !trigger) return;
      const selected = [...select.options].filter(option => option.selected);
      const label = trigger.querySelector("span");
      if (!label) return;
      label.textContent = selected.length === 0
        ? trigger.dataset.placeholder || "Semua"
        : selected.length === 1
          ? selected[0].textContent
          : `${selected.length} dipilih`;
      trigger.classList.toggle("has-selection", selected.length > 0);
    }

    function setProcurementFilterOptions(id, label, values, currentValues) {
      const select = document.getElementById(id);
      if (!select) return;
      const selectedValues = (currentValues || []).filter(value => values.includes(value));
      select.innerHTML = "";
      values.forEach(value => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        option.selected = selectedValues.includes(value);
        select.appendChild(option);
      });
      procurementFilterSelections[id] = selectedValues;

      const menu = document.getElementById(`${id}Menu`);
      if (menu) {
        menu.innerHTML = values.length
          ? values.map(value => {
              const safeValue = escapeDashboardHtml(value);
              const checked = selectedValues.includes(value) ? " checked" : "";
              return `<label class="procurement-filter-option"><input type="checkbox" value="${safeValue}"${checked} onchange="updateProcurementFilterSelection('${id}', this.value, this.checked)"><span>${safeValue}</span></label>`;
            }).join("")
          : '<div class="procurement-filter-empty">Tidak ada pilihan</div>';
      }
      const trigger = document.getElementById(`${id}Trigger`);
      if (trigger) trigger.dataset.placeholder = label;
      updateProcurementFilterTrigger(id);
    }

    function toggleProcurementFilterMenu(id) {
      const menu = document.getElementById(`${id}Menu`);
      const trigger = document.getElementById(`${id}Trigger`);
      if (!menu || !trigger) return;
      const shouldOpen = menu.hidden;
      document.querySelectorAll(".procurement-filter-menu").forEach(otherMenu => {
        otherMenu.hidden = true;
      });
      document.querySelectorAll(".procurement-filter-trigger").forEach(otherTrigger => {
        otherTrigger.setAttribute("aria-expanded", "false");
      });
      menu.hidden = !shouldOpen;
      trigger.setAttribute("aria-expanded", String(shouldOpen));
    }

    function updateProcurementFilterSelection(id, value, checked) {
      const current = getProcurementFilterValues(id);
      setProcurementFilterValues(id, checked ? [...current, value] : current.filter(item => item !== value));
      applyProcurementFilters();
    }

    function procurementRowsForSelectedLevel() {
      const selected = getProcurementFilterValues("dataFilterLevel");
      if (!selected.length) return Array.isArray(rawData) ? rawData : [];
      return (Array.isArray(rawData) ? rawData : []).filter(item =>
        selected.some(level => level.toUpperCase() === "YAYASAN"
          ? isYayasanRecord(item)
          : String(item?.LEVEL || "").trim().toUpperCase() === level.toUpperCase())
      );
    }

    function populateDataProcurementFilters() {
      const selections = {
        level: getProcurementFilterValues("dataFilterLevel"),
        period: getProcurementFilterValues("dataFilterPeriodeThn"),
        bidang: getProcurementFilterValues("dataFilterBidang"),
        bagian: getProcurementFilterValues("dataFilterBagian")
      };
      const source = Array.isArray(rawData) ? rawData : [];
      const levels = new Set(["DIREKTORAT PENDIDIKAN", "DIREKTORAT PENGELOLA WAQAF PRODUKTIF", "YAYASAN"]);
      source.forEach(item => {
        const level = String(item?.LEVEL || "").trim();
        if (level) levels.add(level);
      });

      setProcurementFilterOptions(
        "dataFilterLevel",
        "Semua Level",
        [...levels].sort((a, b) => a.localeCompare(b, "id")),
        selections.level
      );
      const levelRows = procurementRowsForSelectedLevel();
      const periods = [...new Set(levelRows.map(item => String(item?.PERIODE_THN || "").trim()).filter(Boolean))]
        .sort((a, b) => {
          const yearA = Number((a.match(/\d{4}/) || ["0"])[0]);
          const yearB = Number((b.match(/\d{4}/) || ["0"])[0]);
          return yearA - yearB || a.localeCompare(b, "id", { numeric: true });
        });
      const bidang = [...new Set(levelRows.map(item => String(item?.BIDANG || "").trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "id"));
      const bagian = [...new Set(levelRows.map(item => String(item?.BAGIAN || "").trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "id"));
      setProcurementFilterOptions("dataFilterPeriodeThn", "Semua Periode Thn", periods, selections.period);
      setProcurementFilterOptions("dataFilterBidang", "Semua Bidang", bidang, selections.bidang);
      setProcurementFilterOptions("dataFilterBagian", "Semua Bagian", bagian, selections.bagian);
    }

    function handleDataProcurementLevelChange() {
      populateDataProcurementFilters();
      applyProcurementFilters();
    }

    function populateDataProcurementBagianOptions() {
      populateDataProcurementFilters();
    }

    // Format Rupiah
    function formatRupiah(num) {
      return "Rp " + (Number(num) || 0).toLocaleString("id-ID");
    }
    
// Format Rupiah Singkat untuk Sumbu Grafik
function formatRupiahSingkat(value) {

  if (value >= 1000000000) {
    return 'Rp ' +
      (value / 1000000000).toFixed(1) +
      ' M';
  }

  if (value >= 1000000) {
    return 'Rp ' +
      (value / 1000000).toFixed(0) +
      ' Jt';
  }

  if (value >= 1000) {
    return 'Rp ' +
      (value / 1000).toFixed(0) +
      ' Rb';
  }

  return 'Rp ' + value;
}
    // =====================================================
// EXPORT EXCEL - TABLE AKTIF + DESAIN PROFESIONAL
// =====================================================
async function exportToExcel() {

  if (!procurementFilteredData || procurementFilteredData.length === 0) {
    alert("Tidak ada data yang dapat diekspor.");
    return;
  }

  // Tampilkan proses
  const btnExport = document.querySelector(
    'button[onclick="exportToExcel()"]'
  );

  if (btnExport) {
    btnExport.disabled = true;
    btnExport.innerHTML =
      '<i class="fa-solid fa-circle-notch fa-spin"></i><span>Membuat Excel...</span>';
  }

  try {

    // ==========================================
    // BUAT WORKBOOK
    // ==========================================
    const workbook = new ExcelJS.Workbook();

    workbook.creator = "Aplikasi Procurement";
    workbook.lastModifiedBy = "Aplikasi Procurement";
    workbook.created = new Date();
    workbook.modified = new Date();

    const worksheet = workbook.addWorksheet("Data Procurement", {
      views: [
        {
          state: "frozen",
          ySplit: 4
        }
      ]
    });

    // ==========================================
    // JUDUL
    // ==========================================
    worksheet.mergeCells("A1:V1");

    const titleCell = worksheet.getCell("A1");

    titleCell.value = "LAPORAN PROCUREMENT";
    titleCell.font = {
      name: "Arial",
      size: 18,
      bold: true,
      color: {
        argb: "FFFFFF"
      }
    };

    titleCell.alignment = {
      horizontal: "center",
      vertical: "middle"
    };

    titleCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: {
        argb: "0F766E"
      }
    };

    worksheet.getRow(1).height = 32;

    // ==========================================
    // SUB JUDUL
    // ==========================================
    worksheet.mergeCells("A2:V2");

    const subtitleCell = worksheet.getCell("A2");

    subtitleCell.value =
      "DIREKTORAT PENDIDIKAN & UNIT PENDIDIKAN";

    subtitleCell.font = {
      name: "Arial",
      size: 10,
      bold: true,
      color: {
        argb: "D1FAE5"
      }
    };

    subtitleCell.alignment = {
      horizontal: "center",
      vertical: "middle"
    };

    subtitleCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: {
        argb: "115E59"
      }
    };

    worksheet.getRow(2).height = 22;

    // ==========================================
    // INFORMASI EXPORT
    // ==========================================
    worksheet.mergeCells("A3:V3");

    const infoCell = worksheet.getCell("A3");

    const sekarang = new Date();

    infoCell.value =
      "Export: " +
      String(sekarang.getDate()).padStart(2, "0") +
      "-" +
      String(sekarang.getMonth() + 1).padStart(2, "0") +
      "-" +
      sekarang.getFullYear();

    infoCell.font = {
      name: "Arial",
      size: 9,
      italic: true,
      color: {
        argb: "64748B"
      }
    };

    infoCell.alignment = {
      horizontal: "right",
      vertical: "middle"
    };

    worksheet.getRow(3).height = 20;

    // ==========================================
    // HEADER TABLE
    // ==========================================
    const headers = [
      "NO",
      "LEVEL",
      "BIDANG",
      "BAGIAN",
      "TIMELINE",
      "RENCANA ANGGARAN KERJA",
      "NOMINAL ANGGARAN",
      "NOMINAL DIAJUKAN (PPA)",
      "REALISASI",
      "EFISIENSI",
      "STATUS WORK",
      "TGL SELESAI PEKERJAAN",
      "STATUS CAIR",
      "VENDOR",
      "TANGGAL PPA",
      "TANGGAL PENCAIRAN",
      "LINK BERKAS PDF",
      "SUB BAGIAN",
      "BUDGET / NON BUDGET",
      "DATABASE",
      "KATEGORI",
      "JENIS PENGADAAN"
    ];

    // ==========================================
    // DATA
    // ==========================================
    const rows = procurementFilteredData.map((row, index) => {

      return [
        index + 1,

        row.LEVEL || "",
        row.BIDANG || "",
        row.BAGIAN || "",
        row.TIMELINE || "",
        row.RENCANA_ANGGARAN_KERJA || "",

        Number(row.NOMINAL_ANGGARAN) || 0,
        Number(row.NOMINAL_DIAJUKAN) || 0,
        Number(row.REALISASI) || 0,
        Number(row.EFISIENSI) || 0,

        row.STATUS_PEKERJAAN || "",

        formatTanggalIndonesia(row.TGL_SELESAI_PEKERJAAN),

        row.STATUS_PENCAIRAN || "",

        row.VENDOR || "",

        formatTanggalIndonesia(row.TANGGAL_PPA),

        formatTanggalIndonesia(row.TANGGAL_PENCAIRAN),

        row.LINK_BERKAS_PDF || "",

        row.SUB_BAGIAN || "",
        row.BUDGET_NON_BUDGET || "",
        row.DATABASE || "",
        row.KATEGORI || "",
        row.JENIS_PENGADAAN || ""
      ];
    });

    // ==========================================
    // TAMBAHKAN TABLE
    // ==========================================
    worksheet.addTable({
      name: "TabelProcurement",
      ref: "A4",
      headerRow: true,
      totalsRow: false,

      style: {
        theme: "TableStyleMedium2",
        showFirstColumn: false,
        showLastColumn: false,
        showRowStripes: true,
        showColumnStripes: false
      },

      columns: headers.map(header => ({
        name: header
      })),

      rows: rows
    });

    // ==========================================
    // FORMAT KOLOM
    // ==========================================

    // Lebar kolom
    const widths = [
      7,    // NO
      28,   // LEVEL
      30,   // BIDANG
      35,   // BAGIAN
      15,   // TIMELINE
      45,   // RENCANA
      20,   // ANGGARAN
      25,   // DIAJUKAN
      20,   // REALISASI
      20,   // EFISIENSI
      25,   // STATUS WORK
      25,   // TGL SELESAI
      20,   // STATUS CAIR
      30,   // VENDOR
      18,   // TANGGAL PPA
      22,   // TANGGAL PENCAIRAN
      45,   // LINK PDF
      20,   // SUB BAGIAN
      20,   // BUDGET
      15,   // DATABASE
      25,   // KATEGORI
      20    // JENIS
    ];

    widths.forEach((width, index) => {
      worksheet.getColumn(index + 1).width = width;
    });

    // ==========================================
    // FORMAT DATA
    // ==========================================
    const firstDataRow = 5;
    const lastDataRow = 4 + rows.length;

    for (let rowNumber = firstDataRow; rowNumber <= lastDataRow; rowNumber++) {

      const row = worksheet.getRow(rowNumber);

      row.height = 22;

      row.eachCell((cell, colNumber) => {

        cell.font = {
          name: "Arial",
          size: 10,
          color: {
            argb: "1E293B"
          }
        };

        cell.alignment = {
          vertical: "middle"
        };

        cell.border = {
          bottom: {
            style: "hair",
            color: {
              argb: "CBD5E1"
            }
          }
        };
      });

      // NO
      worksheet.getCell(rowNumber, 1).alignment = {
        horizontal: "center",
        vertical: "middle"
      };

      // Nominal Rupiah
      for (let col = 6; col <= 9; col++) {

        const cell = worksheet.getCell(rowNumber, col);

        cell.numFmt = '"Rp "#,##0';

        cell.alignment = {
          horizontal: "right",
          vertical: "middle"
        };
      }

      // Tanggal
      for (let col = 11; col <= 15; col++) {

        worksheet.getCell(rowNumber, col).alignment = {
          horizontal: "center",
          vertical: "middle"
        };
      }

      // Status Work
      const statusWork = worksheet.getCell(rowNumber, 10);

      statusWork.alignment = {
        horizontal: "center",
        vertical: "middle"
      };

      // Status Cair
      const statusCair = worksheet.getCell(rowNumber, 12);

      statusCair.alignment = {
        horizontal: "center",
        vertical: "middle"
      };

      // Link PDF
      const pdfCell = worksheet.getCell(rowNumber, 16);

      if (pdfCell.value && String(pdfCell.value).startsWith("http")) {

        const url = String(pdfCell.value);

        pdfCell.value = {
          text: "Buka Berkas PDF",
          hyperlink: url
        };

        pdfCell.font = {
          name: "Arial",
          size: 10,
          color: {
            argb: "2563EB"
          },
          underline: true
        };

        pdfCell.alignment = {
          horizontal: "center",
          vertical: "middle"
        };
      }
    }

    // ==========================================
    // WARNA STATUS WORK
    // ==========================================
    for (let rowNumber = firstDataRow; rowNumber <= lastDataRow; rowNumber++) {

      const statusCell = worksheet.getCell(rowNumber, 10);

      const status = String(statusCell.value || "").toUpperCase();

      if (status === "DONE") {

        statusCell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: {
            argb: "DCFCE7"
          }
        };

        statusCell.font = {
          name: "Arial",
          size: 10,
          bold: true,
          color: {
            argb: "15803D"
          }
        };

      } else if (status === "PROGRES") {

        statusCell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: {
            argb: "FEF3C7"
          }
        };

        statusCell.font = {
          name: "Arial",
          size: 10,
          bold: true,
          color: {
            argb: "A16207"
          }
        };

      } else if (status === "PENDING") {

        statusCell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: {
            argb: "FEE2E2"
          }
        };

        statusCell.font = {
          name: "Arial",
          size: 10,
          bold: true,
          color: {
            argb: "B91C1C"
          }
        };

      } else if (status === "PROSES PENCAIRAN HARGA") {

        statusCell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: {
            argb: "CFFAFE"
          }
        };

        statusCell.font = {
          name: "Arial",
          size: 10,
          bold: true,
          color: {
            argb: "0E7490"
          }
        };
      }
    }

    // ==========================================
    // WARNA STATUS CAIR
    // ==========================================
    for (let rowNumber = firstDataRow; rowNumber <= lastDataRow; rowNumber++) {

      const cell = worksheet.getCell(rowNumber, 12);

      const status = String(cell.value || "").toUpperCase();

      if (status === "CAIR TAGIHAN") {

        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: {
            argb: "DCFCE7"
          }
        };

        cell.font = {
          name: "Arial",
          size: 10,
          bold: true,
          color: {
            argb: "15803D"
          }
        };

      } else if (status === "PROSES") {

        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: {
            argb: "FEF3C7"
          }
        };

        cell.font = {
          name: "Arial",
          size: 10,
          bold: true,
          color: {
            argb: "A16207"
          }
        };
      }
    }

    // ==========================================
    // HEADER TABLE LEBIH MENARIK
    // ==========================================
    const headerRow = worksheet.getRow(4);

    headerRow.height = 32;

    headerRow.eachCell(cell => {

      cell.font = {
        name: "Arial",
        size: 10,
        bold: true,
        color: {
          argb: "FFFFFF"
        }
      };

      cell.alignment = {
        horizontal: "center",
        vertical: "middle",
        wrapText: true
      };
    });

    // ==========================================
    // AUTO FILTER SUDAH AKTIF DARI TABLE
    // ==========================================

    // ==========================================
    // PRINT SETTINGS
    // ==========================================
    worksheet.pageSetup = {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: worksheet.PAPERSIZE_A4
    };

    worksheet.pageSetup.horizontalDpi = 300;
    worksheet.pageSetup.verticalDpi = 300;

    worksheet.pageMargins = {
      left: 0.25,
      right: 0.25,
      top: 0.5,
      bottom: 0.5,
      header: 0.2,
      footer: 0.2
    };

    // ==========================================
    // FOOTER
    // ==========================================
    worksheet.headerFooter.oddFooter =
      "&C&10Laporan Procurement - Direktorat Pendidikan";

    // ==========================================
    // NAMA FILE
    // ==========================================
    const tanggalFile =
      String(sekarang.getDate()).padStart(2, "0") +
      "-" +
      String(sekarang.getMonth() + 1).padStart(2, "0") +
      "-" +
      sekarang.getFullYear();

    const namaFile =
      `Laporan_Procurement_${tanggalFile}.xlsx`;

    // ==========================================
    // DOWNLOAD
    // ==========================================
    const buffer = await workbook.xlsx.writeBuffer();

    const blob = new Blob(
      [buffer],
      {
        type:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      }
    );

    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");

    a.href = url;
    a.download = namaFile;

    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    URL.revokeObjectURL(url);

    alert(
      "Export Excel berhasil!\n\n" +
      "Data yang diekspor: " +
      dashboardFilteredData.length +
      " baris."
    );

  } catch (error) {

    console.error(error);

    alert(
      "Gagal membuat file Excel:\n" +
      error.message
    );

  } finally {

    if (btnExport) {

      btnExport.disabled = false;

      btnExport.innerHTML =
        '<i class="fa-solid fa-file-excel"></i>' +
        '<span>Export Excel</span>';
    }
  }
}

    // Format Tanggal menjadi DD-MM-YYYY
    function formatTanggalIndonesia(tanggal) {
    if (!tanggal || tanggal === '-') return '-';

    tanggal = String(tanggal).trim();

    // Jika sudah DD-MM-YYYY
    if (/^\d{2}-\d{2}-\d{4}$/.test(tanggal)) {
    return tanggal;
   }

    // Jika YYYY-MM-DD
    const match = tanggal.match(/^(\d{4})-(\d{2})-(\d{2})$/);

   if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`;
    }

   return tanggal;
    }


    // =====================================================
    // EXECUTIVE PROCUREMENT INTELLIGENCE
    // Menghasilkan insight dinamis berdasarkan filter Dashboard.
    // =====================================================
    function renderExecutiveInsight() {
      const data = dashboardFilteredData || [];
      const n = v => Number(v) || 0;
      const money = v => formatRupiah(v);
      const count = data.length;
      let anggaran=0, diajukan=0, realisasi=0, efisiensi=0, done=0, cair=0;
      const bidangMap={}, vendorMap={};
      data.forEach(d=>{
        const a=n(d.NOMINAL_ANGGARAN), q=n(d.NOMINAL_DIAJUKAN), r=n(d.REALISASI);
        anggaran+=a; diajukan+=q; realisasi+=r;
        efisiensi += (d.EFISIENSI!=='' && d.EFISIENSI!=null) ? n(d.EFISIENSI) : Math.max(0,q-r);
        if(String(d.STATUS_PEKERJAAN||'').trim().toUpperCase()==='DONE') done++;
        if(String(d.STATUS_PENCAIRAN||'').trim().toUpperCase()==='CAIR TAGIHAN') cair++;
        const b=String(d.BIDANG||'Tanpa Bidang').trim()||'Tanpa Bidang';
        const v=String(d.VENDOR||'Tanpa Vendor').trim()||'Tanpa Vendor';
        bidangMap[b]=(bidangMap[b]||0)+r; vendorMap[v]=(vendorMap[v]||0)+r;
      });
      const realPct=anggaran?realisasi/anggaran*100:0;
      const subPct=anggaran?diajukan/anggaran*100:0;
      const donePct=count?done/count*100:0;
      const cairPct=count?cair/count*100:0;
      const effPct=anggaran?efisiensi/anggaran*100:0;
      const avg=count?anggaran/count:0;
      const score=Math.round(Math.min(100, realPct*.45+donePct*.35+cairPct*.20));
      const scoreEl=document.getElementById('execHealthScore'); if(scoreEl) scoreEl.textContent=score;
      const badge=document.getElementById('execHealthBadge');
      if(badge){badge.style.borderColor=score>=80?'rgba(0,230,184,.32)':score>=60?'rgba(255,173,51,.3)':'rgba(255,80,110,.32)'; const dot=badge.querySelector('.exec-health-dot'); if(dot){dot.style.background=score>=80?'#00e6b8':score>=60?'#ffad33':'#ff506e';dot.style.boxShadow='0 0 12px '+(score>=80?'#00e6b8':score>=60?'#ffad33':'#ff506e')}}
      const selectedPeriods=getDashboardFilterValues("filterPeriodeThn");
      const period=selectedPeriods.length?selectedPeriods.join(", "):"Semua periode";
      const ctx=document.getElementById('execContext'); if(ctx) ctx.textContent=`Ringkasan manajemen untuk ${period} • ${count.toLocaleString('id-ID')} transaksi terfilter`;
      const set=(id,val)=>{const e=document.getElementById(id);if(e)e.textContent=val};
      set('execAnggaran',money(anggaran));set('execDiajukan',money(diajukan));set('execRealisasi',money(realisasi));
      const bar=(id,p)=>{const e=document.getElementById(id);if(e)e.style.width=Math.min(100,Math.max(0,p))+'%'};
      bar('execAnggaranBar',100);bar('execDiajukanBar',subPct);bar('execRealisasiBar',realPct);
      set('execGap','Gap anggaran → realisasi: '+money(Math.max(0,anggaran-realisasi)));
      set('execTransactions',count.toLocaleString('id-ID'));set('execAvgValue','Rata-rata '+money(avg)+' / transaksi');
      set('execCompletion',donePct.toFixed(1)+'%');set('execPayment',cairPct.toFixed(1)+'%');set('execEfficiency',money(efisiensi));set('execEfficiencyPct',effPct.toFixed(1)+'% dari anggaran');
      const topBid=Object.entries(bidangMap).sort((a,b)=>b[1]-a[1])[0]; const topVen=Object.entries(vendorMap).sort((a,b)=>b[1]-a[1])[0];
      let narrative='';
      if(!count) narrative='Tidak ada transaksi yang memenuhi filter. Reset atau ubah filter untuk melihat insight.';
      else if(realPct>=90 && donePct>=80) narrative=`Kinerja procurement berada pada kondisi kuat: realisasi mencapai ${realPct.toFixed(1)}% dari anggaran dan ${donePct.toFixed(1)}% transaksi telah DONE.`;
      else if(donePct<60) narrative=`Fokus utama saat ini adalah penyelesaian pekerjaan. Hanya ${donePct.toFixed(1)}% transaksi yang DONE, sehingga backlog perlu menjadi prioritas monitoring.`;
      else if(realPct<70) narrative=`Serapan anggaran masih relatif rendah di ${realPct.toFixed(1)}%. Perlu perhatian pada transaksi yang masih berada di tahap proses/pencairan.`;
      else narrative=`Procurement berjalan cukup stabil dengan realisasi ${realPct.toFixed(1)}% dan tingkat penyelesaian ${donePct.toFixed(1)}%. Monitoring pencairan tetap diperlukan.`;
      if(topBid) narrative += ` Kontributor realisasi terbesar: ${topBid[0]} (${money(topBid[1])}).`;
      set('execNarrative',narrative);
      const chips=[]; if(topBid)chips.push('🏢 '+topBid[0]); if(topVen)chips.push('🏆 '+topVen[0]); chips.push('📌 '+(realPct.toFixed(1))+'% terserap');
      const chipEl=document.getElementById('execChips'); if(chipEl)chipEl.innerHTML=chips.map(x=>`<span class="exec-chip">${x}</span>`).join('');
      const actions=[];
      const pending=data.filter(d=>['PENDING','PROGRES','PROSES PENCAIRAN HARGA'].includes(String(d.STATUS_PEKERJAAN||'').trim().toUpperCase())).length;
      const unpaid=data.filter(d=>String(d.STATUS_PENCAIRAN||'').trim().toUpperCase()!=='CAIR TAGIHAN').length;
      if(pending>0) actions.push(['fa-hourglass-half','Backlog pekerjaan',`${pending} transaksi belum DONE dan perlu dipantau.`]);
      if(unpaid>0) actions.push(['fa-money-bill-transfer','Pencairan belum selesai',`${unpaid} transaksi belum berstatus CAIR TAGIHAN.`]);
      if(realPct<90) actions.push(['fa-chart-line','Serapan anggaran',`Masih ada gap ${money(Math.max(0,anggaran-realisasi))} terhadap anggaran.`]);
      if(effPct>10) actions.push(['fa-piggy-bank','Efisiensi signifikan',`Efisiensi mencapai ${effPct.toFixed(1)}% dari anggaran.`]);
      if(!actions.length) actions.push(['fa-circle-check','Kondisi terkendali','Tidak ada red flag utama dari filter aktif.']);
      const actEl=document.getElementById('execActions'); if(actEl)actEl.innerHTML=actions.slice(0,4).map(a=>`<div class="exec-action"><i class="fa-solid ${a[0]}"></i><div><b>${a[1]}</b><span>${a[2]}</span></div></div>`).join('');
      // Perbandingan periode sebelumnya hanya jika satu periode dipilih.
      const deltaEl=document.getElementById('execDelta'), deltaLabel=document.getElementById('execDeltaLabel');
      if(deltaEl&&deltaLabel){
        const m=period.match(/^(\d{4})\/(\d{4})$/);
        if(m){const prev=(Number(m[1])-1)+'/'+(Number(m[2])-1); const prevData=(Array.isArray(rawData)?rawData:[]).filter(d=>!isYayasanRecord(d)&&String(d.PERIODE_THN||'').trim()===prev); const pa=prevData.reduce((x,d)=>x+n(d.NOMINAL_ANGGARAN),0),pr=prevData.reduce((x,d)=>x+n(d.REALISASI),0); const pp=pa?pr/pa*100:0; const delta=realPct-pp; deltaEl.textContent=(delta>=0?'+':'')+delta.toFixed(1)+' pp';deltaEl.style.color=delta>=0?'#00e6b8':'#ff6b81';deltaLabel.textContent=`Realisasi vs ${prev}`;}else{deltaEl.textContent='—';deltaLabel.textContent='Pilih periode untuk melihat perubahan';}}
    }

    // Render Ringkasan KPI Cards
    function renderKPIs() {
      const n = v => Number(v) || 0;
      const currentData = Array.isArray(dashboardFilteredData) ? dashboardFilteredData : [];

      let totalAnggaran = 0;
      let totalDiajukan = 0;
      let totalRealisasi = 0;

      currentData.forEach(d => {
        totalAnggaran += n(d.NOMINAL_ANGGARAN);
        totalDiajukan += n(d.NOMINAL_DIAJUKAN);
        totalRealisasi += n(d.REALISASI);
      });

      const totalEfisiensi = Math.max(0, totalDiajukan - totalRealisasi);
      const persenRealisasi = totalAnggaran > 0
        ? (totalRealisasi / totalAnggaran) * 100
        : 0;

      document.getElementById("kpiAnggaran").innerText = formatRupiah(totalAnggaran);
      document.getElementById("kpiDiajukan").innerText = formatRupiah(totalDiajukan);
      document.getElementById("kpiRealisasi").innerText = formatRupiah(totalRealisasi);
      document.getElementById("kpiEfisiensi").innerText = formatRupiah(totalEfisiensi);
      document.getElementById("kpiPersenRealisasi").innerText =
        persenRealisasi.toFixed(2) + "%";

      /* =====================================================
         KPI YOY — dibandingkan periode akademik sebelumnya
         Contoh: 2026/2027 dibandingkan 2025/2026.
         Filter lain (Bidang/Bagian/Status/Keterangan) tetap sama.
         ===================================================== */
      const periodEl = document.getElementById("filterPeriodeThn");
      const selectedPeriods = getDashboardFilterValues("filterPeriodeThn");
      const currentPeriod = selectedPeriods.length === 1 ? selectedPeriods[0] : "";

      let previousPeriod = "";
      let previousData = [];

      const periodMatch = currentPeriod.match(/^(\d{4})\/(\d{4})$/);
      if (periodMatch) {
        previousPeriod =
          (Number(periodMatch[1]) - 1) + "/" +
          (Number(periodMatch[2]) - 1);

        /*
         * dashboardFilteredDataTanpaPeriode sudah dibentuk oleh
         * applyDashboardFilters() dengan semua filter lain tetap aktif,
         * hanya filter PERIODE_THN yang sengaja dikeluarkan.
         */
        const sameFilterData = Array.isArray(dashboardFilteredDataTanpaPeriode)
          ? dashboardFilteredDataTanpaPeriode
          : [];

        previousData = sameFilterData.filter(d =>
          String(d.PERIODE_THN || "").trim() === previousPeriod
        );
      }

      let prevAnggaran = 0;
      let prevDiajukan = 0;
      let prevRealisasi = 0;

      previousData.forEach(d => {
        prevAnggaran += n(d.NOMINAL_ANGGARAN);
        prevDiajukan += n(d.NOMINAL_DIAJUKAN);
        prevRealisasi += n(d.REALISASI);
      });

      const prevEfisiensi = Math.max(0, prevDiajukan - prevRealisasi);
      const prevPersenRealisasi = prevAnggaran > 0
        ? (prevRealisasi / prevAnggaran) * 100
        : 0;

      /*
       * Persentase perubahan = ((tahun sekarang - tahun sebelumnya)
       * / nilai tahun sebelumnya) x 100.
       */
      function kpiYoYChange(current, previous) {
        if (!Number.isFinite(current)) current = 0;
        if (!Number.isFinite(previous)) previous = 0;

        if (previous === 0 && current === 0) {
          return {type:"flat", pct:0};
        }

        if (previous === 0 && current !== 0) {
          return {type:"new", pct:null};
        }

        return {
          type: current > previous ? "up" : current < previous ? "down" : "flat",
          pct: ((current - previous) / Math.abs(previous)) * 100
        };
      }

      function renderKpiYoY(elementId, current, previous) {
        const el = document.getElementById(elementId);
        if (!el) return;

        el.className = "kpi-yoy";

        if (!periodMatch) {
          el.classList.add("yoy-disabled");
          el.innerHTML =
            '<i class="fa-solid fa-minus"></i>' +
            '<span class="yoy-percent">—</span>' +
            '<span class="yoy-vs">pilih periode</span>';
          el.title = "Pilih satu periode untuk melihat perbandingan tahun sebelumnya.";
          return;
        }

        const result = kpiYoYChange(current, previous);
        const icon =
          result.type === "up" ? "fa-arrow-trend-up" :
          result.type === "down" ? "fa-arrow-trend-down" :
          result.type === "new" ? "fa-sparkles" :
          "fa-minus";

        if (result.type === "up") el.classList.add("yoy-up");
        else if (result.type === "down") el.classList.add("yoy-down");
        else if (result.type === "new") el.classList.add("yoy-new");
        else el.classList.add("yoy-flat");

        const percentText =
          result.type === "new"
            ? "Baru"
            : Math.abs(result.pct).toFixed(1) + "%";

        const sign =
          result.type === "up" ? "+" :
          result.type === "down" ? "−" :
          "";

        // Selisih nominal absolut terhadap periode sebelumnya.
        // Untuk KPI persentase, selisih ditampilkan dalam percentage point.
        const isPercentageKpi = elementId === "kpiYoYPersen";
        const rawDiff = Number(current || 0) - Number(previous || 0);

        let diffText = "";
        if (result.type === "new") {
          diffText = isPercentageKpi
            ? `selisih ${rawDiff >= 0 ? "+" : "−"}${Math.abs(rawDiff).toFixed(2)} poin`
            : `selisih ${formatRupiah(Math.abs(rawDiff))}`;
        } else if (isPercentageKpi) {
          const diffSign = rawDiff > 0 ? "+" : rawDiff < 0 ? "−" : "";
          diffText = `selisih ${diffSign}${Math.abs(rawDiff).toFixed(2)} poin`;
        } else {
          const diffSign = rawDiff > 0 ? "+" : rawDiff < 0 ? "−" : "";
          diffText = `selisih ${diffSign}${formatRupiah(Math.abs(rawDiff))}`;
        }

        el.innerHTML =
          `<i class="fa-solid ${icon}"></i>` +
          `<span class="yoy-percent">${sign}${percentText}</span>` +
          `<span class="yoy-vs">vs ${previousPeriod}</span>` +
          `<span class="yoy-diff">• ${diffText}</span>`;

        el.title =
          result.type === "new"
            ? `Nilai tahun sebelumnya (${previousPeriod}) = 0. ${diffText}`
            : `${result.type === "up" ? "Naik" : result.type === "down" ? "Turun" : "Tetap"} ${Math.abs(result.pct).toFixed(1)}% dibanding ${previousPeriod}. ${diffText}.`;
      }

      renderKpiYoY("kpiYoYAnggaran", totalAnggaran, prevAnggaran);
      renderKpiYoY("kpiYoYDiajukan", totalDiajukan, prevDiajukan);
      renderKpiYoY("kpiYoYRealisasi", totalRealisasi, prevRealisasi);
      renderKpiYoY("kpiYoYEfisiensi", totalEfisiensi, prevEfisiensi);
      renderKpiYoY("kpiYoYPersen", persenRealisasi, prevPersenRealisasi);

      // Command Center metrics
      const totalTransaksi = currentData.length;
      const doneCount = currentData.filter(d => {
        const s = String(d.STATUS_PEKERJAAN || "").trim().toUpperCase();
        return s === "DONE" || s === "SELESAI";
      }).length;
      const cairCount = currentData.filter(d =>
        String(d.STATUS_PENCAIRAN || "").trim().toUpperCase() === "CAIR TAGIHAN"
      ).length;

      const realPctNum = totalAnggaran > 0 ? (totalRealisasi / totalAnggaran) * 100 : 0;
      const donePctNum = totalTransaksi > 0 ? (doneCount / totalTransaksi) * 100 : 0;
      const cairPctNum = totalTransaksi > 0 ? (cairCount / totalTransaksi) * 100 : 0;
      const health = Math.round(
        Math.min(100, realPctNum * .45 + donePctNum * .35 + cairPctNum * .20)
      );

      const setText = (id, value) => {
        const e = document.getElementById(id);
        if (e) e.textContent = value;
      };

      setText("pulseTransactions", totalTransaksi.toLocaleString("id-ID"));
      setText("pulseRealization", realPctNum.toFixed(1) + "%");
      setText("pulsePayment", cairPctNum.toFixed(1) + "%");

      const now = new Date();
      setText(
        "pulseUpdated",
        now.toLocaleTimeString("id-ID", {hour:"2-digit", minute:"2-digit"})
      );

      setText("dashboardHealthScore", health);
      setText(
        "dashboardHealthLabel",
        health >= 80 ? "HEALTHY" : health >= 60 ? "MONITORING" : "ATTENTION"
      );

      const healthRing = document.getElementById("dashboardHealthRing");
      if (healthRing) {
        const color =
          health >= 80 ? "#00e6b8" :
          health >= 60 ? "#ffad33" :
          "#ff506e";

        healthRing.style.borderColor = color;
        healthRing.style.boxShadow =
          `0 0 22px ${color}33, inset 0 0 18px ${color}18`;

        healthRing.querySelector("span")?.style.setProperty("color", color);
      }
    }

  // =====================================================
// PLUGIN 3D PIE REALISTIS
// =====================================================
const pie3DPlugin = {

  id: 'realisticPie3D',

  // Matikan gambar pie bawaan Chart.js
  beforeDatasetDraw(chart, args) {

  if (
    chart.canvas.id !== 'chartStatusPencairan' &&
    chart.canvas.id !== 'chartStatusDatabase'
  ) {
    return false;
  }

  return false;
},

afterDatasetsDraw(chart) {

  if (
    chart.canvas.id !== 'chartStatusPencairan' &&
    chart.canvas.id !== 'chartStatusDatabase'
  ) {
    return;
  }



    const ctx = chart.ctx;
    const dataset = chart.data.datasets[0];
    const meta = chart.getDatasetMeta(0);

    if (!meta.data.length) return;

    const values = dataset.data;
    const colors = dataset.backgroundColor;

    const total = values.reduce((a, b) => a + b, 0);

    if (total <= 0) return;

    // =================================================
    // POSISI DAN UKURAN
    // =================================================
    const first = meta.data[0];

    const cx = first.x;
    const cy = first.y - 8;

    const radius = first.outerRadius;

    // Oval / perspektif
    const scaleY = 0.62;

    // Ketebalan 3D
    const depth = 30;

    // Jarak slice CAIR TAGIHAN
    const explode = 14;


    // =================================================
    // HITUNG SUDUT SETIAP SLICE
    // =================================================
    let currentAngle = -Math.PI / 2;

    const slices = [];

    values.forEach((value, index) => {

      const angle =
        (value / total) * Math.PI * 2;

      const startAngle = currentAngle;
      const endAngle = currentAngle + angle;

      const middleAngle =
        startAngle + angle / 2;

      slices.push({
        startAngle,
        endAngle,
        middleAngle,
        color: colors[index],
        index
      });

      currentAngle = endAngle;
    });


    // =================================================
    // FUNGSI GAMBAR SLICE
    // =================================================
    function drawSlice(slice, yOffset, color) {

      let offsetX = 0;
      let offsetY = 0;

      // CAIR TAGIHAN = slice pertama
      if (slice.index === 0) {

        offsetX =
          Math.cos(slice.middleAngle) *
          explode;

        offsetY =
          Math.sin(slice.middleAngle) *
          explode;
      }


      ctx.beginPath();


      // Titik tengah
      ctx.moveTo(
        cx + offsetX,
        cy + yOffset + offsetY
      );


      // Garis ke awal slice
      ctx.lineTo(
        cx +
        Math.cos(slice.startAngle) * radius +
        offsetX,

        cy +
        yOffset +
        Math.sin(slice.startAngle) *
        radius * scaleY +
        offsetY
      );


      // Permukaan ellipse
      ctx.ellipse(
        cx + offsetX,
        cy + yOffset + offsetY,

        radius,
        radius * scaleY,

        0,

        slice.startAngle,
        slice.endAngle
      );


      // Kembali ke tengah
      ctx.lineTo(
        cx + offsetX,
        cy + yOffset + offsetY
      );

      ctx.closePath();

      ctx.fillStyle = color;
      ctx.fill();
    }


    // =================================================
    // BAYANGAN
    // =================================================
    ctx.save();

    ctx.shadowColor =
      'rgba(0,0,0,0.65)';

    ctx.shadowBlur = 20;

    ctx.shadowOffsetY = 14;


    // =================================================
    // BAGIAN BAWAH / KETEBALAN 3D
    // =================================================
    for (let y = depth; y >= 1; y--) {

      slices.forEach(slice => {

        const darkColor =
          shadeColor(
            slice.color,
            -15
          );

        drawSlice(
          slice,
          y,
          darkColor
        );
      });
    }

    ctx.restore();


    // =================================================
    // GAMBAR PERMUKAAN ATAS
    // =================================================
    slices.forEach(slice => {

      drawSlice(
        slice,
        0,
        slice.color
      );
    });


    // =================================================
    // GARIS HIGHLIGHT PERMUKAAN
    // =================================================
    slices.forEach(slice => {

      let offsetX = 0;
      let offsetY = 0;

      if (slice.index === 0) {

        offsetX =
          Math.cos(slice.middleAngle) *
          explode;

        offsetY =
          Math.sin(slice.middleAngle) *
          explode;
      }


      ctx.beginPath();

      ctx.ellipse(
        cx + offsetX,
        cy + offsetY,

        radius,
        radius * scaleY,

        0,

        slice.startAngle,
        slice.endAngle
      );

      ctx.strokeStyle =
        'rgba(255,255,255,0.18)';

      ctx.lineWidth = 2;

      ctx.stroke();
    });
  }
};


// =====================================================
// WARNA 3D
// =====================================================
function shadeColor(color, percent) {

  if (!color || !color.startsWith('#')) {
    return color;
  }

  const hex = color.substring(1);

  let r = parseInt(hex.substring(0, 2), 16);
  let g = parseInt(hex.substring(2, 4), 16);
  let b = parseInt(hex.substring(4, 6), 16);

  r = Math.max(
    0,
    Math.min(
      255,
      r + r * percent / 100
    )
  );

  g = Math.max(
    0,
    Math.min(
      255,
      g + g * percent / 100
    )
  );

  b = Math.max(
    0,
    Math.min(
      255,
      b + b * percent / 100
    )
  );

  return `rgb(
    ${Math.round(r)},
    ${Math.round(g)},
    ${Math.round(b)}
  )`;
}

// =====================================================
// CHART.JS 3D SEMU
// =====================================================

const chart3DPlugin = {
  id: "chart3DPlugin",

  beforeDatasetsDraw(chart) {
    const { ctx } = chart;
    const depthX = 9;
    const depthY = 7;

    chart.data.datasets.forEach((dataset, datasetIndex) => {
      const meta = chart.getDatasetMeta(datasetIndex);
      if (!meta || meta.hidden) return;

      meta.data.forEach(bar => {
        if (!bar || typeof bar.x !== "number") return;

        const props = bar.getProps(["x", "y", "base", "width"], true);
        const x = props.x;
        const y = props.y;
        const base = props.base;
        const width = props.width;
        if (!width || base <= y) return;

        const left = x - width / 2;
        const right = x + width / 2;
        const bg = typeof dataset.backgroundColor === "string" ? dataset.backgroundColor : "#00E5FF";
        const sideColor = darkenColor(bg, 0.38);
        const topColor = lightenColor(bg, 0.28);

        ctx.save();

        // Soft neon glow behind each column
        ctx.shadowColor = bg;
        ctx.shadowBlur = 14;
        ctx.globalAlpha = 0.48;

        // Right 3D side
        ctx.beginPath();
        ctx.moveTo(right, y);
        ctx.lineTo(right + depthX, y - depthY);
        ctx.lineTo(right + depthX, base - depthY);
        ctx.lineTo(right, base);
        ctx.closePath();
        ctx.fillStyle = sideColor;
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;

        // Top 3D face
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(left + depthX, y - depthY);
        ctx.lineTo(right + depthX, y - depthY);
        ctx.lineTo(right, y);
        ctx.closePath();
        ctx.fillStyle = topColor;
        ctx.fill();

        // Bright top edge
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(left + depthX, y - depthY);
        ctx.lineTo(right + depthX, y - depthY);
        ctx.lineTo(right, y);
        ctx.closePath();
        ctx.strokeStyle = "rgba(255,255,255,0.48)";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.restore();
      });
    });
  },

  afterDatasetsDraw(chart) {
    const { ctx } = chart;

    chart.data.datasets.forEach((dataset, datasetIndex) => {
      const meta = chart.getDatasetMeta(datasetIndex);
      if (!meta || meta.hidden) return;

      meta.data.forEach(bar => {
        if (!bar || typeof bar.x !== "number") return;

        const props = bar.getProps(["x", "y", "base", "width"], true);
        const x = props.x;
        const y = props.y;
        const base = props.base;
        const width = props.width;
        if (!width || base <= y) return;

        const left = x - width / 2;
        const right = x + width / 2;
        const bg = typeof dataset.backgroundColor === "string" ? dataset.backgroundColor : "#00E5FF";

        ctx.save();
        ctx.strokeStyle = bg;
        ctx.lineWidth = 1.2;
        ctx.shadowColor = bg;
        ctx.shadowBlur = 9;

        // Neon vertical edges
        ctx.beginPath();
        ctx.moveTo(left, y + 1);
        ctx.lineTo(left, base);
        ctx.moveTo(right, y + 1);
        ctx.lineTo(right, base);
        ctx.stroke();

        // Neon top edge
        ctx.beginPath();
        ctx.moveTo(left, y + 0.5);
        ctx.lineTo(right, y + 0.5);
        ctx.stroke();

        ctx.restore();
      });
    });
  }
};

function darkenColor(hex, amount = 0.3) {

  const color = hex.replace("#", "");

  const r = parseInt(color.substring(0, 2), 16);
  const g = parseInt(color.substring(2, 4), 16);
  const b = parseInt(color.substring(4, 6), 16);

  return `rgb(
    ${Math.round(r * (1 - amount))},
    ${Math.round(g * (1 - amount))},
    ${Math.round(b * (1 - amount))}
  )`;
}


function lightenColor(hex, amount = 0.2) {

  const color = hex.replace("#", "");

  const r = parseInt(color.substring(0, 2), 16);
  const g = parseInt(color.substring(2, 4), 16);
  const b = parseInt(color.substring(4, 6), 16);

  return `rgb(
    ${Math.min(255, Math.round(r + (255 - r) * amount))},
    ${Math.min(255, Math.round(g + (255 - g) * amount))},
    ${Math.min(255, Math.round(b + (255 - b) * amount))}
  )`;
}

    // =====================================================
    // PLUGIN: STATUS PEKERJAAN - DONUT 3D NEON CLEAN
    // =====================================================
    const statusPekerjaan3DPlugin = {
      id: "statusPekerjaan3D",

      // 3D tanpa bayangan hitam besar
      beforeDatasetsDraw(chart) {
        const ctx = chart.ctx;
        const meta = chart.getDatasetMeta(0);
        if (!meta || !meta.data || !meta.data.length) return;

        const dataset = chart.data.datasets[0];
        const depth = 8;

        ctx.save();
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;

        for (let layer = depth; layer >= 1; layer--) {
          meta.data.forEach((arc, index) => {
            if (!arc || !arc.outerRadius) return;
            const value = Number(dataset.data[index] || 0);
            if (value <= 0) return;

            const color = dataset.backgroundColor[index];

            ctx.beginPath();
            ctx.arc(arc.x, arc.y + layer, arc.outerRadius, arc.startAngle, arc.endAngle);
            ctx.arc(arc.x, arc.y + layer, arc.innerRadius, arc.endAngle, arc.startAngle, true);
            ctx.closePath();
            ctx.fillStyle = darkenColor(color, 0.30);
            ctx.fill();
          });
        }
        ctx.restore();
      },

      afterDatasetsDraw(chart) {
        const ctx = chart.ctx;
        const meta = chart.getDatasetMeta(0);
        const dataset = chart.data.datasets[0];
        if (!meta || !meta.data || !meta.data.length) return;

        const values = dataset.data.map(v => Number(v || 0));
        const total = values.reduce((sum, value) => sum + value, 0);
        if (total <= 0) return;

        // Neon glow setiap potongan — tanpa shadow hitam
        meta.data.forEach((arc, index) => {
          const value = values[index];
          if (value <= 0) return;
          const color = dataset.backgroundColor[index];

          ctx.save();
          ctx.beginPath();
          ctx.arc(arc.x, arc.y, arc.outerRadius + 1, arc.startAngle, arc.endAngle);
          ctx.arc(arc.x, arc.y, arc.innerRadius - 1, arc.endAngle, arc.startAngle, true);
          ctx.closePath();
          ctx.shadowColor = color;
          ctx.shadowBlur = 12;
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        });

        // Persentase hanya muncul untuk nilai > 0
        meta.data.forEach((arc, index) => {
          const value = values[index];
          if (value <= 0) return;

          const percentage = (value / total) * 100;
          if (percentage <= 0) return;

          const angle = (arc.startAngle + arc.endAngle) / 2;
          const labelRadius = arc.innerRadius + (arc.outerRadius - arc.innerRadius) * 0.56;
          const x = arc.x + Math.cos(angle) * labelRadius;
          const y = arc.y + Math.sin(angle) * labelRadius;

          ctx.save();
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.font = "800 12px 'Plus Jakarta Sans', Arial";
          ctx.fillStyle = "#ffffff";
          ctx.shadowColor = colorForLabel(dataset.backgroundColor[index]);
          ctx.shadowBlur = 7;
          ctx.fillText(percentage.toFixed(1) + "%", x, y);
          ctx.restore();
        });

        // Tengah donut
        const firstArc = meta.data.find((arc, i) => values[i] > 0) || meta.data[0];
        const cx = firstArc.x;
        const cy = firstArc.y;
        const innerRadius = firstArc.innerRadius;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, innerRadius + 1, 0, Math.PI * 2);
        ctx.fillStyle = "#071B38";
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.fill();
        ctx.restore();

        // Ring cyan tipis, tanpa efek hitam
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(25,199,255,0.65)";
        ctx.lineWidth = 1.5;
        ctx.shadowColor = "#26C9E8";
        ctx.shadowBlur = 8;
        ctx.stroke();
        ctx.restore();

        // Total / 100%
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowBlur = 0;

        ctx.font = "600 9px 'Plus Jakarta Sans', Arial";
        ctx.fillStyle = "#94A3B8";
        ctx.fillText("Total", cx, cy - 8);

        ctx.font = "900 14px 'Plus Jakarta Sans', Arial";
        ctx.fillStyle = "#FFFFFF";
        ctx.shadowColor = "#26C9E8";
        ctx.shadowBlur = 7;
        ctx.fillText("100%", cx, cy + 8);
        ctx.restore();
      }
    };

    function colorForLabel(hex) {
      return hex || "#26C9E8";
    }

    // Render Visualisasi Charts
    function renderCharts() {
      // =====================================================
      // CHART 1: STATUS PEKERJAAN - DONUT NEON MODERN
      // =====================================================
      const statusWorkCount = {
        "DONE": 0,
        "PROGRES": 0,
        "PROSES PENCAIRAN HARGA": 0,
        "PENDING": 0
      };

      dashboardFilteredData.forEach(d => {
        const st = String(d.STATUS_PEKERJAAN || "PENDING").trim().toUpperCase();
        if (statusWorkCount[st] !== undefined) {
          statusWorkCount[st]++;
        } else {
          statusWorkCount["PENDING"]++;
        }
      });

      const statusWorkTotal = Object.values(statusWorkCount).reduce((a,b) => a + b, 0);
      const statusWorkCanvas = document.getElementById("chartStatusPekerjaan");

      const centerTextPlugin = {
        id: "dashboardCenterText",
        afterDraw(chart, args, opts) {
          if (!chart.chartArea) return;
          const meta = chart.getDatasetMeta(0);
          if (!meta || !meta.data || !meta.data.length) return;

          const first = meta.data[0];
          const x = first.x;
          const y = first.y + (opts.yOffset || 0);
          const ctx = chart.ctx;

          ctx.save();
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";

          ctx.font = "700 9px 'Plus Jakarta Sans', Arial";
          ctx.fillStyle = opts.labelColor || "#8FA3BB";
          ctx.fillText(opts.label || "TOTAL", x, y - 11);

          ctx.font = "900 23px 'Plus Jakarta Sans', Arial";
          ctx.fillStyle = opts.valueColor || "#FFFFFF";
          ctx.shadowColor = opts.glowColor || "#26C9E8";
          ctx.shadowBlur = 10;
          ctx.fillText(String(opts.value ?? ""), x, y + 10);
          ctx.restore();
        }
      };

      if (chartWorkStatus) {
        chartWorkStatus.destroy();
      }

      if (statusWorkCanvas) {
        chartWorkStatus = new Chart(statusWorkCanvas, {
          type: "doughnut",
          plugins: [centerTextPlugin],
          data: {
            labels: [
              "DONE",
              "PROGRES",
              "PROSES PENCAIRAN HARGA",
              "PENDING"
            ],
            datasets: [{
              data: [
                statusWorkCount["DONE"],
                statusWorkCount["PROGRES"],
                statusWorkCount["PROSES PENCAIRAN HARGA"],
                statusWorkCount["PENDING"]
              ],
              backgroundColor: [
                "#22D7D4",
                "#8A7BFF",
                "#D957E8",
                "#8B7CFF"
              ],
              borderColor: "#071B38",
              borderWidth: 3,
              spacing: 2,
              hoverOffset: 7
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "58%",
            layout: {
              padding: { top: 3, right: 14, bottom: 2, left: 14 }
            },
            plugins: {
              dashboardCenterText: {
                label: "TOTAL",
                value: statusWorkTotal,
                valueColor: "#FFFFFF",
                labelColor: "#8FA3BB",
                glowColor: "#26C9E8"
              },
              legend: {
                position: "bottom",
                align: "center",
                labels: {
                  color: "#D7E2EF",
                  usePointStyle: true,
                  pointStyle: "circle",
                  boxWidth: 7,
                  boxHeight: 7,
                  padding: 9,
                  font: {
                    family: "'Plus Jakarta Sans', Arial",
                    size: 7.5,
                    weight: "700"
                  }
                }
              },
              tooltip: {
                backgroundColor: "rgba(4,15,35,0.97)",
                borderColor: "#26C9E8",
                borderWidth: 1,
                titleColor: "#FFFFFF",
                bodyColor: "#D7E2EF",
                padding: 10,
                callbacks: {
                  label: function(context) {
                    const value = Number(context.raw || 0);
                    const total = context.dataset.data.reduce((a, b) => a + Number(b || 0), 0);
                    const persen = total > 0 ? (value / total * 100).toFixed(1) : "0.0";
                    return `${context.label}: ${value} (${persen}%)`;
                  }
                }
              }
            }
          }
        });
      }

      const workSummary = document.getElementById("statusWorkSummary");
      const workBadge = document.getElementById("statusWorkTotalBadge");

      if (workBadge) workBadge.textContent = `TOTAL ${statusWorkTotal}`;

      if (workSummary) {
        const workItems = [
          ["DONE", statusWorkCount["DONE"], "#22D7D4"],
          ["PROGRES", statusWorkCount["PROGRES"], "#8A7BFF"],
          ["PROSES PENCAIRAN HARGA", statusWorkCount["PROSES PENCAIRAN HARGA"], "#D957E8"],
          ["PENDING", statusWorkCount["PENDING"], "#8B7CFF"]
        ];

        workSummary.innerHTML = workItems.map(([label, value, color]) => {
          const pct = statusWorkTotal ? (value / statusWorkTotal * 100) : 0;
          return `
            <div class="status-summary-item" style="--status-color:${color}">
              <div class="status-summary-label"><span class="status-dot"></span><span>${label}</span></div>
              <strong>${value}</strong>
              <small>${pct.toFixed(0)}%</small>
            </div>
          `;
        }).join("");
      }

      // =====================================================
      // CHART 2: STATUS PENCAIRAN KEUANGAN - DONUT SAMA
      // DENGAN STATUS PEKERJAAN
      // =====================================================
      const statusCairCount = {
        "CAIR TAGIHAN": 0,
        "PROSES": 0
      };

      dashboardFilteredData.forEach(d => {
        const st = String(d.STATUS_PENCAIRAN || "PROSES").trim().toUpperCase();
        if (st === "CAIR TAGIHAN") {
          statusCairCount["CAIR TAGIHAN"]++;
        } else {
          // Semua status selain CAIR TAGIHAN dikelompokkan sebagai PROSES,
          // sama seperti logika sebelumnya.
          statusCairCount["PROSES"]++;
        }
      });

      const paymentTotal =
        statusCairCount["CAIR TAGIHAN"] +
        statusCairCount["PROSES"];

      const paymentCanvas = document.getElementById("chartStatusPencairan");

      if (chartPayStatus) {
        chartPayStatus.destroy();
      }

      if (paymentCanvas) {
        chartPayStatus = new Chart(paymentCanvas, {
          type: "doughnut",
          plugins: [centerTextPlugin],
          data: {
            labels: [
              "CAIR TAGIHAN",
              "PROSES"
            ],
            datasets: [{
              data: [
                statusCairCount["CAIR TAGIHAN"],
                statusCairCount["PROSES"]
              ],
              backgroundColor: [
                "#22D7D4",
                "#D957E8"
              ],
              borderColor: "#071B38",
              borderWidth: 3,
              spacing: 2,
              hoverOffset: 7
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "58%",
            layout: {
              padding: { top: 3, right: 14, bottom: 2, left: 14 }
            },
            plugins: {
              dashboardCenterText: {
                label: "TOTAL",
                value: paymentTotal,
                valueColor: "#FFFFFF",
                labelColor: "#8FA3BB",
                glowColor: "#26C9E8"
              },
              legend: {
                position: "bottom",
                align: "center",
                labels: {
                  color: "#D7E2EF",
                  usePointStyle: true,
                  pointStyle: "circle",
                  boxWidth: 7,
                  boxHeight: 7,
                  padding: 9,
                  font: {
                    family: "'Plus Jakarta Sans', Arial",
                    size: 7.5,
                    weight: "700"
                  }
                }
              },
              tooltip: {
                backgroundColor: "rgba(4,15,35,0.97)",
                borderColor: "#26C9E8",
                borderWidth: 1,
                titleColor: "#FFFFFF",
                bodyColor: "#D7E2EF",
                padding: 10,
                callbacks: {
                  label: function(context) {
                    const value = Number(context.raw || 0);
                    const total = context.dataset.data.reduce((a, b) => a + Number(b || 0), 0);
                    const persen = total > 0 ? (value / total * 100).toFixed(1) : "0.0";
                    return `${context.label}: ${value} (${persen}%)`;
                  }
                }
              }
            }
          }
        });
      }

      const paymentSummary = document.getElementById("statusPaymentSummary");
      const paymentBadge = document.getElementById("statusPaymentTotalBadge");

      if (paymentBadge) {
        paymentBadge.textContent = `TOTAL ${paymentTotal}`;
      }

      if (paymentSummary) {
        const paymentItems = [
          ["CAIR TAGIHAN", statusCairCount["CAIR TAGIHAN"], "#22D7D4"],
          ["PROSES", statusCairCount["PROSES"], "#D957E8"]
        ];

        paymentSummary.innerHTML = paymentItems.map(([label, value, color]) => {
          const pct = paymentTotal ? (value / paymentTotal * 100) : 0;
          return `
            <div class="status-summary-item" style="--status-color:${color}">
              <div class="status-summary-label"><span class="status-dot"></span><span>${label}</span></div>
              <strong>${value}</strong>
              <small>${pct.toFixed(0)}%</small>
            </div>
          `;
        }).join("");
      }

      // =====================================================
      // CHART 3: STATUS DATABASE - SEMI DOUGHNUT
      // =====================================================
      const databaseCount = {
        "DONE": 0,
        "PENDING": 0
      };

      dashboardFilteredData.forEach(d => {
        const statusDatabase = String(d.DATABASE || "PENDING").trim().toUpperCase();
        if (statusDatabase === "DONE") {
          databaseCount.DONE++;
        } else {
          databaseCount.PENDING++;
        }
      });

      const databaseTotal =
        databaseCount.DONE +
        databaseCount.PENDING;

      const databaseDonePct = databaseTotal
        ? (databaseCount.DONE / databaseTotal * 100)
        : 0;

      if (chartDatabase) {
        chartDatabase.destroy();
      }

      const databaseCanvas =
        document.getElementById("chartStatusDatabase");

      if (databaseCanvas) {
        chartDatabase = new Chart(databaseCanvas, {
          type: "doughnut",
          plugins: [centerTextPlugin],
          data: {
            labels: ["DONE", "PENDING"],
            datasets: [{
              data: [
                databaseCount.DONE,
                databaseCount.PENDING
              ],
              backgroundColor: [
                "#28D6C8",
                "#FF9F5A"
              ],
              borderColor: "#071B38",
              borderWidth: 3,
              spacing: 2
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            rotation: -90,
            circumference: 180,
            cutout: "67%",
            layout: {
              padding: { top: 5, right: 10, bottom: 0, left: 10 }
            },
            plugins: {
              dashboardCenterText: {
                label: "DONE",
                value: `${databaseDonePct.toFixed(0)}%`,
                valueColor: "#FFFFFF",
                labelColor: "#8FA3BB",
                glowColor: "#22D7D4",
                yOffset: -58
              },
              legend: {
                position: "bottom",
                align: "center",
                labels: {
                  color: "#D7E2EF",
                  usePointStyle: true,
                  pointStyle: "circle",
                  boxWidth: 7,
                  boxHeight: 7,
                  padding: 12,
                  font: {
                    family: "'Plus Jakarta Sans', Arial",
                    size: 8,
                    weight: "700"
                  }
                }
              },
              tooltip: {
                backgroundColor: "rgba(4,15,35,0.97)",
                borderColor: "#26C9E8",
                borderWidth: 1,
                callbacks: {
                  label: function(context) {
                    const value = Number(context.raw || 0);
                    const total = context.dataset.data.reduce((a, b) => a + Number(b || 0), 0);
                    const persen = total > 0 ? (value / total * 100).toFixed(1) : "0.0";
                    return `${context.label}: ${value} (${persen}%)`;
                  }
                }
              }
            }
          }
        });
      }

      const databaseSummary = document.getElementById("databaseSummary");
      if (databaseSummary) {
        const pendingPct = databaseTotal ? (databaseCount.PENDING / databaseTotal * 100) : 0;
        databaseSummary.innerHTML = `
          <div class="database-summary-item done">
            <span><i class="status-dot"></i> DONE</span>
            <strong>${databaseCount.DONE}</strong>
            <small>${databaseDonePct.toFixed(0)}%</small>
          </div>
          <div class="database-summary-divider"></div>
          <div class="database-summary-item pending">
            <span><i class="status-dot"></i> PENDING</span>
            <strong>${databaseCount.PENDING}</strong>
            <small>${pendingPct.toFixed(0)}%</small>
          </div>
        `;
      }

    }
    
// =====================================================
// FILTER PERIODE KHUSUS GRAFIK
// HANYA UNTUK PENDIDIKAN & DIREKTORAT PENDIDIKAN
// =====================================================

const filterPeriodePendidikan =
  document.getElementById("filterPeriodePendidikan")?.value || "";


// =====================================================
// DATA DASAR GRAFIK
// =====================================================

const dataGrafikPendidikan = filterPeriodePendidikan
  ? dashboardFilteredDataTanpaPeriode.filter(d =>
      String(d.PERIODE_THN || "").trim() === filterPeriodePendidikan
    )
  : dashboardFilteredDataTanpaPeriode;


// =====================================================
// PENDIDIKAN
// =====================================================

const pendidikanData = dataGrafikPendidikan.filter(d =>
  String(d.KATEGORI || "")
    .trim()
    .toUpperCase() === "PENDIDIKAN"
);


// =====================================================
// DIREKTORAT PENDIDIKAN
// =====================================================

const direktoratPendidikanData = dataGrafikPendidikan.filter(d =>
  String(d.KATEGORI || "")
    .trim()
    .toUpperCase() === "DIREKTORAT PENDIDIKAN"
);


// =====================================================
// GROUP DATA PER TAHUN
// =====================================================

function groupPendidikanByYear(data) {

  const result = {};

  data.forEach(d => {

    const tahun = String(d.PERIODE_THN || "").trim();

    if (!tahun) return;

    if (!result[tahun]) {
      result[tahun] = {
        anggaran: 0,
        diajukan: 0,
        realisasi: 0,
        efisiensi: 0
      };
    }

    result[tahun].anggaran +=
      Number(d.NOMINAL_ANGGARAN) || 0;

    result[tahun].diajukan +=
      Number(d.NOMINAL_DIAJUKAN) || 0;

    result[tahun].realisasi +=
      Number(d.REALISASI) || 0;

    result[tahun].efisiensi +=
      Number(d.EFISIENSI) || 0;

  });

  return result;
}


const pendidikanPerTahun =
  groupPendidikanByYear(pendidikanData);

const direktoratPerTahun =
  groupPendidikanByYear(direktoratPendidikanData);


// =====================================================
// GABUNGKAN SEMUA TAHUN
// =====================================================

const semuaTahun = [
  ...new Set([
    ...Object.keys(pendidikanPerTahun),
    ...Object.keys(direktoratPerTahun)
  ])
].sort((a, b) => Number(a) - Number(b));


// =====================================================
// HAPUS CHART LAMA
// =====================================================

if (chartPendidikanDirektorat) {
  chartPendidikanDirektorat.destroy();
}


const canvas =
  document.getElementById("chartPendidikanDirektorat");


if (canvas) {

  chartPendidikanDirektorat = new Chart(canvas, {

    type: "bar",

    data: {

      labels: semuaTahun,

      datasets: [

// ==========================================
// PENDIDIKAN — NEON CYAN / BLUE
// ==========================================

{
  label: "Pendidikan - Anggaran",

  data: semuaTahun.map(t =>
    pendidikanPerTahun[t]?.anggaran || 0
  ),

  backgroundColor: "#00E5FF",
  borderColor: "#00FFFF",

  borderWidth: 2,
  borderRadius: 3,
borderSkipped: false,

  barPercentage: 0.75,
  categoryPercentage: 0.65
},

{
  label: "Pendidikan - Diajukan",

  data: semuaTahun.map(t =>
    pendidikanPerTahun[t]?.diajukan || 0
  ),

  backgroundColor: "#00B8FF",
  borderColor: "#38F9FF",

  borderWidth: 2,
  borderRadius: 3,
borderSkipped: false,

  barPercentage: 0.75,
  categoryPercentage: 0.65
},

{
  label: "Pendidikan - Realisasi",

  data: semuaTahun.map(t =>
    pendidikanPerTahun[t]?.realisasi || 0
  ),

  backgroundColor: "#00FF9D",
  borderColor: "#39FFB6",

  borderWidth: 2,
  borderRadius: 3,
borderSkipped: false,

  barPercentage: 0.75,
  categoryPercentage: 0.65
},

{
  label: "Pendidikan - Efisiensi",

  data: semuaTahun.map(t =>
    pendidikanPerTahun[t]?.efisiensi || 0
  ),

  backgroundColor: "#A8FF00",
  borderColor: "#D4FF4F",

  borderWidth: 2,
  borderRadius: 3,
borderSkipped: false,

  barPercentage: 0.75,
  categoryPercentage: 0.65
},


// ==========================================
// DIREKTORAT PENDIDIKAN — NEON PURPLE / MAGENTA
// ==========================================

{
  label: "Direktorat Pendidikan - Anggaran",

  data: semuaTahun.map(t =>
    direktoratPerTahun[t]?.anggaran || 0
  ),

  backgroundColor: "#B026FF",
  borderColor: "#E100FF",

  borderWidth: 2,
  borderRadius: 3,
borderSkipped: false,

  barPercentage: 0.75,
  categoryPercentage: 0.65
},

{
  label: "Direktorat Pendidikan - Diajukan",

  data: semuaTahun.map(t =>
    direktoratPerTahun[t]?.diajukan || 0
  ),

  backgroundColor: "#8A2BE2",
  borderColor: "#C850FF",

  borderWidth: 2,
  borderRadius: 3,
borderSkipped: false,

  barPercentage: 0.75,
  categoryPercentage: 0.65
},

{
  label: "Direktorat Pendidikan - Realisasi",

  data: semuaTahun.map(t =>
    direktoratPerTahun[t]?.realisasi || 0
  ),

  backgroundColor: "#FF00A8",
  borderColor: "#FF4DCC",

  borderWidth: 2,
  borderRadius: 3,
borderSkipped: false,

  barPercentage: 0.75,
  categoryPercentage: 0.65
},

{
  label: "Direktorat Pendidikan - Efisiensi",

  data: semuaTahun.map(t =>
    direktoratPerTahun[t]?.efisiensi || 0
  ),

  backgroundColor: "#FF5C00",
  borderColor: "#FF8A3D",

  borderWidth: 2,
  borderRadius: 3,
borderSkipped: false,

  barPercentage: 0.75,
  categoryPercentage: 0.65
}

      ]
        },

    plugins: [chart3DPlugin],

    options: {

      responsive: true,

      maintainAspectRatio: false,

      plugins: {

        legend: {
          position: "bottom",

          labels: {
            color: "#cbd5e1",
            font: {
              size: 9
            },
            boxWidth: 10
          }
        },

        tooltip: {

          callbacks: {

            label: function(context) {

              return (
                context.dataset.label +
                ": Rp " +
                formatRupiah(context.raw)
              );

            }

          }

        }

      },

      scales: {

        x: {

          ticks: {
            color: "#94a3b8"
          },

          grid: {
            display: false
          }

        },

        y: {

          beginAtZero: true,

          ticks: {

            color: "#94a3b8",

            callback: function(value) {
              return formatRupiahSingkat(value);
            }

          }

        }

      }

    }

  });

}

      // =====================================================
      // CHART 3-5: GRAFIK UTAMA DASHBOARD
      // =====================================================
      function renderAdditionalDashboardCharts() {
        const chartNumber = value => {
          if (typeof value === "number") return Number.isFinite(value) ? value : 0;
          const text = String(value ?? "").trim();
          if (!text) return 0;
          const cleaned = text.replace(/[^0-9,.-]/g, "").replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(/,/g, ".");
          const n = Number(cleaned);
          return Number.isFinite(n) ? n : 0;
        };

      /// Chart 3: Top 5 Vendor (Realisasi Terbesar)
const vendorTotals = {};

dashboardFilteredData.forEach(d => {
  const v = String(d.VENDOR || "Lainnya").trim() || "Lainnya";
  vendorTotals[v] = (vendorTotals[v] || 0) + (chartNumber(d.REALISASI) || 0);
});

const sortedVendors = Object.entries(vendorTotals)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 5);

if (chartVendor) {
  try { chartVendor.destroy(); } catch(e) {}
  chartVendor = null;
}

// =====================================================
// TOP 5 VENDOR — HORIZONTAL RANKED BAR
// Hanya menampilkan 5 vendor dengan REALISASI terbesar.
// =====================================================
const vendorEl = document.getElementById("chartTopVendor");

if (vendorEl) {
  const maxVendor = Math.max(...sortedVendors.map(v => Number(v[1]) || 0), 1);

  const vendorColors = [
    ["#26C9E8", "#7B61FF"],
    ["#00E6B8", "#26C9E8"],
    ["#7B61FF", "#D85CFF"],
    ["#D85CFF", "#FF9F5A"],
    ["#FF9F5A", "#FFD166"]
  ];

  const safeVendorName = value => String(value ?? "")
    .replace(/[&<>"']/g, ch => ({
      "&":"&amp;",
      "<":"&lt;",
      ">":"&gt;",
      "\"":"&quot;",
      "'":"&#39;"
    }[ch]));

  vendorEl.innerHTML = sortedVendors.map((item, rowIndex) => {
    const name = String(item[0] || "Lainnya");
    const safeName = safeVendorName(name);
    const value = Number(item[1]) || 0;
    const pct = maxVendor ? (value / maxVendor) * 100 : 0;
    const [color1, color2] = vendorColors[rowIndex % vendorColors.length];

    return `
      <div class="vendor-rank-row"
           data-vendor-name="${safeName}"
           data-vendor-value="${value}"
           data-vendor-rank="${rowIndex + 1}"
           data-vendor-pct="${pct.toFixed(1)}"
           style="--vendor-color-1:${color1};--vendor-color-2:${color2}">
        <div class="vendor-rank-top">
          <div class="vendor-rank-left">
            <span class="vendor-rank-badge">${rowIndex + 1}</span>
            <span class="vendor-rank-name" title="${safeName}">${safeName}</span>
          </div>
          <span class="vendor-rank-value">Rp ${formatRupiah(value)}</span>
        </div>

        <div class="vendor-rank-track">
          <span class="vendor-rank-fill" style="width:${Math.max(pct, value > 0 ? 2 : 0)}%"></span>
        </div>

        <div class="vendor-rank-meta">
          <span>Realisasi</span>
          <span>${pct.toFixed(1)}% dari vendor #1</span>
        </div>
      </div>`;
  }).join("");

  if (!sortedVendors.length) {
    vendorEl.innerHTML = '<div class="vendor-rank-empty"><i class="fa-solid fa-chart-column"></i><span>Belum ada data vendor.</span></div>';
  } else {
    let vendorTip = document.getElementById("vendorFloatingTooltip");

    if (!vendorTip) {
      vendorTip = document.createElement("div");
      vendorTip.id = "vendorFloatingTooltip";
      vendorTip.className = "vendor-floating-tooltip";
      document.body.appendChild(vendorTip);
    }

    vendorEl.querySelectorAll(".vendor-rank-row").forEach(row => {
      const showVendorTip = (ev) => {
        const name = row.dataset.vendorName || "Lainnya";
        const value = Number(row.dataset.vendorValue) || 0;
        const rank = row.dataset.vendorRank || "-";
        const pct = Math.max(0, Math.min(100, Number(row.dataset.vendorPct) || 0));

        vendorTip.innerHTML = `
          <div class="vendor-tip-head">
            <div class="vendor-tip-rank">#${rank}</div>
            <div class="vendor-tip-name">${name}</div>
          </div>
          <div class="vendor-tip-label">Total Realisasi</div>
          <div class="vendor-tip-value">Rp ${formatRupiah(value)}</div>
          <div class="vendor-tip-meter"><span style="width:${pct}%"></span></div>
          <div class="vendor-tip-foot">
            <span>Proporsi terhadap vendor #1</span>
            <b>${pct.toFixed(1)}%</b>
          </div>`;

        vendorTip.classList.add("show");

        const pad = 12;
        let x = ev.clientX + 14;
        let y = ev.clientY + 14;
        const w = vendorTip.offsetWidth || 220;
        const h = vendorTip.offsetHeight || 100;

        if (x + w > window.innerWidth - pad) x = ev.clientX - w - 14;
        if (y + h > window.innerHeight - pad) y = ev.clientY - h - 14;

        vendorTip.style.left = Math.max(pad, x) + "px";
        vendorTip.style.top = Math.max(pad, y) + "px";
      };

      row.addEventListener("mouseenter", showVendorTip);
      row.addEventListener("mousemove", showVendorTip);
      row.addEventListener("mouseleave", () => vendorTip.classList.remove("show"));
    });
  }
}
      // Chart 4: Realisasi Per Bagian — BAR + LINE JUMLAH PENGADAAN
      // Bar  : Anggaran vs Realisasi
      // Line : jumlah transaksi/pengadaan per bagian
      const bagianGroup = {};

      dashboardFilteredData.forEach(d => {
        const bagian = String(d.BAGIAN || "Lainnya").trim() || "Lainnya";

        if (!bagianGroup[bagian]) {
          bagianGroup[bagian] = {
            anggaran: 0,
            realisasi: 0,
            jumlahPengadaan: 0
          };
        }

        bagianGroup[bagian].anggaran += chartNumber(d.NOMINAL_ANGGARAN) || 0;
        bagianGroup[bagian].realisasi += chartNumber(d.REALISASI) || 0;

        // Setiap baris data procurement dihitung sebagai 1 pengadaan.
        bagianGroup[bagian].jumlahPengadaan += 1;
      });

      const bagianLabels = Object.keys(bagianGroup);
      const bagianJumlahPengadaan = bagianLabels.map(
        b => bagianGroup[b].jumlahPengadaan
      );

      if (chartBagian) chartBagian.destroy();

      const chartBagianCanvas = document.getElementById("chartRealisasiBagian");

      if (chartBagianCanvas) {
        chartBagian = new Chart(chartBagianCanvas, {
          type: "bar",
          plugins: [chart3DPlugin],
          data: {
            labels: bagianLabels,
            datasets: [
              {
                type: "bar",
                label: "Anggaran",
                data: bagianLabels.map(b => bagianGroup[b].anggaran),
                backgroundColor: "#D946EF",
                borderColor: "#F5B8FF",
                borderWidth: 1,
                borderRadius: 4,
                borderSkipped: false,
                order: 2
              },
              {
                type: "bar",
                label: "Realisasi",
                data: bagianLabels.map(b => bagianGroup[b].realisasi),
                backgroundColor: "#06B6D4",
                borderColor: "#8BF5FF",
                borderWidth: 1,
                borderRadius: 4,
                borderSkipped: false,
                order: 2
              },
              {
                // LINE DI ATAS BAR: JUMLAH PENGADAAN PER BAGIAN
                type: "line",
                label: "Jumlah Pengadaan",
                data: bagianJumlahPengadaan,
                yAxisID: "yJumlahPengadaan",
                borderColor: "#FF9F5A",
                backgroundColor: "#FF9F5A",
                borderWidth: 2.5,
                tension: 0.35,
                cubicInterpolationMode: "monotone",
                pointRadius: 4,
                pointHoverRadius: 6,
                pointBackgroundColor: "#FFB86B",
                pointBorderColor: "#FFFFFF",
                pointBorderWidth: 1.5,
                fill: false,
                spanGaps: true,
                order: 1
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
              intersect: false,
              mode: "index"
            },

            plugins: {
              legend: {
                position: "top",
                labels: {
                  color: "#cbd5e1",
                  font: {
                    size: 10,
                    weight: "600"
                  },
                  usePointStyle: true,
                  pointStyleWidth: 16,
                  padding: 14
                }
              },

              tooltip: {
                backgroundColor: "rgba(4,15,32,.97)",
                titleColor: "#FFFFFF",
                bodyColor: "#DDEBFA",
                borderColor: "rgba(25,199,255,.45)",
                borderWidth: 1,
                padding: 10,

                callbacks: {
                  label: function(context) {
                    const label = context.dataset.label || "";

                    if (label === "Jumlah Pengadaan") {
                      return label + ": " +
                        Number(context.parsed.y || 0).toLocaleString("id-ID") +
                        " pengadaan";
                    }

                    return label + ": " +
                      formatRupiah(context.parsed.y || 0);
                  }
                }
              }
            },

            scales: {
              x: {
                ticks: {
                  color: "#cbd5e1",
                  font: {
                    size: 9,
                    weight: "600"
                  },
                  maxRotation: 18,
                  minRotation: 18
                },

                grid: {
                  color: "rgba(25,199,255,0.07)"
                }
              },

              // Sumbu kiri untuk nilai rupiah
              y: {
                beginAtZero: true,
                position: "left",

                ticks: {
                  color: "#94a3b8",
                  font: {
                    size: 9
                  },
                  callback: function(value) {
                    return formatRupiahSingkat(value);
                  }
                },

                grid: {
                  color: "rgba(25,199,255,0.08)"
                }
              },

              // Sumbu kanan khusus jumlah pengadaan
              yJumlahPengadaan: {
                beginAtZero: true,
                position: "right",

                suggestedMax: Math.max(...bagianJumlahPengadaan, 1) + 2,

                ticks: {
                  color: "#FFB347",
                  font: {
                    size: 9,
                    weight: "700"
                  },
                  precision: 0,
                  stepSize: 1,
                  callback: function(value) {
                    return Number(value).toLocaleString("id-ID");
                  }
                },

                grid: {
                  drawOnChartArea: false
                },

                border: {
                  display: false
                }
              }
            }
          }
        });
      }

      // Chart 5: RINGKASAN PER BIDANG UTAMA
      // MODEL: donut persentase + progress bars + badge efisiensi.
      // Data tetap berasal dari dashboardFilteredData.
      const bidangUtamaGroup = {};

      dashboardFilteredData.forEach(d => {
        const bidang = String(d.BIDANG || "LAINNYA").trim() || "LAINNYA";

        if (!bidangUtamaGroup[bidang]) {
          bidangUtamaGroup[bidang] = {
            anggaran: 0,
            diajukan: 0,
            realisasi: 0,
            efisiensi: 0
          };
        }

        const anggaran = chartNumber(d.NOMINAL_ANGGARAN) || 0;
        const diajukan = chartNumber(d.NOMINAL_DIAJUKAN) || 0;
        const realisasi = chartNumber(d.REALISASI) || 0;
        const efField = chartNumber(d.EFISIENSI);

        bidangUtamaGroup[bidang].anggaran += anggaran;
        bidangUtamaGroup[bidang].diajukan += diajukan;
        bidangUtamaGroup[bidang].realisasi += realisasi;
        bidangUtamaGroup[bidang].efisiensi += Number.isFinite(efField)
          ? efField
          : Math.max(0, anggaran - realisasi);
      });

      const bidangSummaryList = document.getElementById("bidangSummaryList");

      if (bidangSummaryList) {
        const bidangEntries = Object.entries(bidangUtamaGroup)
          .sort((a, b) => b[1].realisasi - a[1].realisasi);

        if (!bidangEntries.length) {
          bidangSummaryList.innerHTML =
            `<div class="bidang-summary-empty">
              <i class="fa-solid fa-chart-simple"></i>
              <span>Tidak ada data bidang pada filter aktif.</span>
            </div>`;
        } else {
          const safeText = value => {
            const text = String(value ?? "");
            return text.replace(/[&<>"']/g, ch => ({
              "&":"&amp;",
              "<":"&lt;",
              ">":"&gt;",
              '"':"&quot;",
              "'":"&#039;"
            }[ch]));
          };

          const money = value => formatRupiah(Number(value || 0));

          bidangSummaryList.innerHTML = bidangEntries.map(([bidang, item]) => {
            const anggaran = Math.max(0, Number(item.anggaran) || 0);
            const diajukan = Math.max(0, Number(item.diajukan) || 0);
            const realisasi = Math.max(0, Number(item.realisasi) || 0);
            const efisiensi = Math.max(0, Number(item.efisiensi) || 0);

            const maxValue = Math.max(anggaran, diajukan, realisasi, 1);
            const realPct = anggaran > 0
              ? Math.max(0, Math.min(100, (realisasi / anggaran) * 100))
              : 0;

            const anggaranWidth = Math.max(4, Math.min(100, (anggaran / maxValue) * 100));
            const diajukanWidth = Math.max(4, Math.min(100, (diajukan / maxValue) * 100));
            const realisasiWidth = Math.max(4, Math.min(100, (realisasi / maxValue) * 100));

            const donutDeg = Math.max(0, Math.min(360, realPct * 3.6));
            const pctText = realPct.toFixed(1).replace(".0", "");

            return `
              <div class="bidang-summary-row">
                <div class="bidang-summary-donut"
                     style="--bidang-pct:${donutDeg}deg"
                     aria-label="${safeText(bidang)} ${pctText}% realisasi">
                  <div class="bidang-summary-donut-inner">${pctText}%</div>
                </div>

                <div class="bidang-summary-main">
                  <div class="bidang-summary-name" title="${safeText(bidang)}">
                    ${safeText(bidang)}
                  </div>

                  <div class="bidang-summary-metric">
                    <span class="bidang-summary-label">Anggaran</span>
                    <span class="bidang-summary-track">
                      <span class="bidang-summary-fill anggaran" style="width:${anggaranWidth}%"></span>
                    </span>
                    <strong>${money(anggaran)}</strong>
                  </div>

                  <div class="bidang-summary-metric">
                    <span class="bidang-summary-label">Diajukan</span>
                    <span class="bidang-summary-track">
                      <span class="bidang-summary-fill diajukan" style="width:${diajukanWidth}%"></span>
                    </span>
                    <strong>${money(diajukan)}</strong>
                  </div>

                  <div class="bidang-summary-metric">
                    <span class="bidang-summary-label">Realisasi</span>
                    <span class="bidang-summary-track">
                      <span class="bidang-summary-fill realisasi" style="width:${realisasiWidth}%"></span>
                    </span>
                    <strong>${money(realisasi)}</strong>
                  </div>
                </div>

                <div class="bidang-summary-efficiency">
                  <span class="bidang-efficiency-icon">
                    <i class="fa-solid fa-arrow-trend-down"></i>
                  </span>
                  <span class="bidang-efficiency-text">
                    <small>Efisiensi</small>
                    <strong>${money(efisiensi)}</strong>
                  </span>
                </div>
              </div>
            `;
          }).join("");
        }
      }

    }

// 6. TOTAL REALISASI BERDASARKAN BULAN & TAHUN
// =========================================

    function hexToRgba(hex, alpha) {
      const h = String(hex || "").replace("#", "");
      if (h.length !== 6) return `rgba(25,199,255,${alpha})`;
      const r = parseInt(h.substring(0,2),16);
      const g = parseInt(h.substring(2,4),16);
      const b = parseInt(h.substring(4,6),16);
      return `rgba(${r},${g},${b},${alpha})`;
    }

function renderChartRealisasiBulanan() {
      const canvas = document.getElementById("chartRealisasiBulanan");
      if (!canvas || typeof Chart === "undefined") return;

      // =====================================================
      // Pendidikan mengikuti tahun ajaran; Yayasan dan Waqaf mengikuti tahun kalender.
      // Data: PERIODE_THN + TIMELINE + REALISASI
      // =====================================================
      const selectedLevels = getDashboardFilterValues("filterLevel").map(level => level.toUpperCase());
      const isEducationLevel = selectedLevels.length > 0 &&
        selectedLevels.every(level => level === "DIREKTORAT PENDIDIKAN");
      const monthNames = isEducationLevel ? [
        "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
        "Jan", "Feb", "Mar", "Apr", "Mei", "Jun"
      ] : [
        "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
        "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
      ];

      const monthAliases = {
        "JANUARI": 0, "JAN": 0,
        "FEBRUARI": 1, "FEBUARI": 1, "FEB": 1,
        "MARET": 2, "MAR": 2,
        "APRIL": 3, "APR": 3,
        "MEI": 4, "MAY": 4,
        "JUNI": 5, "JUN": 5,
        "JULI": 6, "JUL": 6,
        "AGUSTUS": 7, "AGUST": 7, "AGU": 7, "AUG": 7,
        "SEPTEMBER": 8, "SEPT": 8, "SEP": 8,
        "OKTOBER": 9, "OKT": 9, "OCT": 9,
        "NOVEMBER": 10, "NOV": 10,
        "DESEMBER": 11, "DES": 11, "DEC": 11
      };

      const periodColors = {
        "2024/2025": "#26C9E8",
        "2025/2026": "#7B61FF",
        "2026/2027": "#F04FA8",
        "2027/2028": "#FFB347"
      };

      const fallbackColors = [
        "#26C9E8", "#7B61FF", "#F04FA8", "#FFB347", "#22D7D4", "#D8A7FF"
      ];

      const yearFilter = document.getElementById("trendDashboardYearFilter");
      const trendSource = dashboardFilteredDataTanpaPeriode || [];
      const availablePeriods = [...new Set(trendSource.map(row=>String(row.PERIODE_THN||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
      if(yearFilter){const current=yearFilter.value;yearFilter.innerHTML='<option value="">Semua Tahun</option>'+availablePeriods.map(p=>`<option value="${p}">${p}</option>`).join("");if(availablePeriods.includes(current))yearFilter.value=current;}
      const selectedYear=yearFilter?.value||"";
      const dataByPeriod = {};

      trendSource.forEach(row => {
        if(selectedYear && String(row.PERIODE_THN||"").trim()!==selectedYear)return;
        const period = String(row.PERIODE_THN || "").trim();
        if (!period) return;

        let month = String(row.TIMELINE || "").trim().toUpperCase();
        let monthIndex = monthAliases[month];

        if (monthIndex === undefined) {
          const rawDate = String(row.TIMELINE || row.TGL_SELESAI_PEKERJAAN || "").trim();
          const parsed = new Date(rawDate);
          if (!isNaN(parsed.getTime())) monthIndex = parsed.getMonth();
        }

        if (monthIndex === undefined || monthIndex < 0 || monthIndex > 11) return;

        if (!dataByPeriod[period]) dataByPeriod[period] = Array(12).fill(0);

        const displayMonthIndex = isEducationLevel ? (monthIndex + 6) % 12 : monthIndex;
        dataByPeriod[period][displayMonthIndex] += Number(row.REALISASI) || 0;
      });

      const periods = Object.keys(dataByPeriod).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true })
      );
      const note = document.getElementById("trendChartNote");
      if (note) {
        const cycle = isEducationLevel ? "Juli–Juni" : "Januari–Desember";
        const cycleDescription = isEducationLevel
          ? "Siklus tahun ajaran Direktorat Pendidikan: Juli sampai Juni."
          : "Siklus tahun kalender Yayasan dan Direktorat Pengelola Waqaf Produktif: Januari sampai Desember.";
        const noteText = note.querySelector("span");
        if (noteText) noteText.textContent = `Siklus ${cycle}. Tren realisasi pengadaan ditampilkan per bulan.`;
        note.setAttribute("aria-label", cycleDescription);
      }

      if (chartRealisasiBulanan) {
        chartRealisasiBulanan.destroy();
        chartRealisasiBulanan = null;
      }

      // Setiap periode menjadi garis realisasi dengan area transparan.
      const datasets = periods.map((period, index) => {
        const color = periodColors[period] || fallbackColors[index % fallbackColors.length];

        return {
          label: period,
          data: dataByPeriod[period],
          borderColor: color,
          borderWidth: 2.2,
          backgroundColor: function(context) {
            const chart = context.chart;
            const area = chart.chartArea;
            if (!area) return color + "30";

            const gradient = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            gradient.addColorStop(0, color + "78");
            gradient.addColorStop(0.35, color + "4C");
            gradient.addColorStop(0.72, color + "20");
            gradient.addColorStop(1, color + "03");
            return gradient;
          },
          fill: true,
          tension: 0.48,
          cubicInterpolationMode: "monotone",
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: "#FFFFFF",
          pointBorderColor: color,
          pointBorderWidth: 2,
          pointHoverBackgroundColor: "#FFFFFF",
          pointHoverBorderColor: color,
          pointHoverBorderWidth: 2,
          borderCapStyle: "round",
          borderJoinStyle: "round",
          spanGaps: true,
          order: index
        };
      });

      // Glow halus pada garis, tanpa membuat area terlalu menyala.
      const trendGlowPlugin = {
        id: "trendAreaGlowDashboard",
        beforeDatasetDraw(chart, args) {
          const meta = args.meta;
          if (!meta || !meta.dataset) return;
          const color = meta.dataset.options.borderColor || "#26C9E8";
          const ctx = chart.ctx;
          ctx.save();
          ctx.shadowColor = color;
          ctx.shadowBlur = 8;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 0;
        },
        afterDatasetDraw(chart) {
          chart.ctx.restore();
        }
      };

      chartRealisasiBulanan = new Chart(canvas, {
        type: "line",
        data: { labels: monthNames, datasets },
        plugins: [trendGlowPlugin],
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 550, easing: "easeOutQuart" },
          interaction: { intersect: false, mode: "index" },
          layout: { padding: { top: 10, right: 8, bottom: 2, left: 4 } },
          plugins: {
            legend: {
              display: true,
              position: "top",
              align: "start",
              labels: {
                color: "#D7E9FF",
                usePointStyle: true,
                pointStyle: "circle",
                boxWidth: 8,
                boxHeight: 8,
                padding: 16,
                font: { size: 10, weight: "600" }
              }
            },
            tooltip: {
              backgroundColor: "rgba(3, 18, 48, 0.97)",
              titleColor: "#FFFFFF",
              bodyColor: "#D7E9FF",
              borderColor: "rgba(38,160,255,.55)",
              borderWidth: 1,
              padding: 10,
              displayColors: true,
              callbacks: {
                title: function(items) { return items.length ? items[0].label : ""; },
                label: function(context) {
                  return context.dataset.label + ": " + formatRupiah(context.parsed.y || 0);
                }
              }
            }
          },
          scales: {
            x: {
              offset: false,
              ticks: { color: "rgba(215,233,255,.82)", font: { size: 10, weight: "600" }, padding: 5 },
              grid: { color: "rgba(77,158,255,.15)", lineWidth: 1 },
              border: { display: false }
            },
            y: {
              beginAtZero: true,
              ticks: {
                color: "rgba(215,233,255,.68)",
                font: { size: 9 },
                padding: 5,
                callback: function(value) { return formatRupiahSingkat(value); }
              },
              grid: { color: "rgba(77,158,255,.16)", lineWidth: 1, borderDash: [3, 3] },
              border: { display: false }
            }
          }
        }
      });
    }

function renderProcurementTotals(displayRows) {
  // Ringkasan mengikuti baris yang benar-benar tampil setelah filter kolom.
  const data = Array.isArray(displayRows)
    ? displayRows
    : (typeof getProcurementTableDisplayData === "function"
        ? getProcurementTableDisplayData()
        : (Array.isArray(procurementFilteredData) ? procurementFilteredData : []));

  let totalAnggaran = 0;
  let totalDiajukan = 0;
  let totalRealisasi = 0;
  let totalEfisiensi = 0;

  data.forEach(row => {
    const anggaran = Number(row.NOMINAL_ANGGARAN) || 0;
    const diajukan = Number(row.NOMINAL_DIAJUKAN) || 0;
    const realisasi = Number(row.REALISASI) || 0;

    totalAnggaran += anggaran;
    totalDiajukan += diajukan;
    totalRealisasi += realisasi;

    // Mengikuti kolom EFISIENSI yang tampil pada tabel.
    // Jika field kosong/tidak numerik, gunakan Anggaran - Realisasi.
    const efField = Number(row.EFISIENSI);
    totalEfisiensi += Number.isFinite(efField)
      ? efField
      : Math.max(0, anggaran - realisasi);
  });

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = formatRupiah(value);
  };

  setText("totalNominalAnggaran", totalAnggaran);
  setText("totalNominalDiajukan", totalDiajukan);
  setText("totalRealisasi", totalRealisasi);
  setText("totalEfisiensi", totalEfisiensi);

  const countEl = document.getElementById("procurementTotalCount");
  if (countEl) {
    countEl.textContent =
      data.length.toLocaleString("id-ID") + " data";
  }

  // Jika dialog Asisten Hitung sedang terbuka, hasil mengikuti filter terbaru.
  if (typeof refreshKeteranganCalculator === "function") {
    refreshKeteranganCalculator();
  }
}


    // Filter dan sorting mandiri untuk setiap kolom Data Procurement.
    const procurementColumnFields = ["NO","BIDANG","BAGIAN","TIMELINE","RENCANA_ANGGARAN_KERJA","NOMINAL_ANGGARAN","NOMINAL_DIAJUKAN","REALISASI","EFISIENSI","STATUS_PEKERJAAN","TGL_SELESAI_PEKERJAAN","STATUS_PENCAIRAN","TANGGAL_PENCAIRAN","VENDOR","PERIODE_THN","KETERANGAN","DATABASE","LINK_BERKAS_PDF",null];
    const procurementColumnFilters = {};
    let procurementSortColumn = -1;
    let procurementSortDirection = "asc";

    function procurementCellValue(row, field) {
      if (!field) return "";
      if (["NOMINAL_ANGGARAN","NOMINAL_DIAJUKAN","REALISASI","EFISIENSI","NO"].includes(field)) {
        const n = Number(String(row[field] ?? "").replace(/[^\d.-]/g,""));
        return Number.isFinite(n) ? n : 0;
      }
      return String(row[field] ?? "").trim();
    }

    function setupProcurementColumnFilters() {
      const table = document.getElementById("procurementTable");
      if (!table) return;

      table.querySelectorAll("thead th").forEach((th, colIndex) => {
        const select = th.querySelector(".column-filter");
        const tools = th.querySelector(".column-head-tools");
        if (!select || !tools) return;

        const oldLabel = tools.querySelector(".column-sort-btn");
        const label = oldLabel ? oldLabel.textContent.trim() : (select.getAttribute("aria-label") || "").replace(/^Filter\s+/i,"");
        if (!tools.querySelector(".column-filter-icon")) {
          tools.innerHTML = "";
          const title = document.createElement("span");
          title.className = "column-head-label";
          title.textContent = label;
          const iconBtn = document.createElement("button");
          iconBtn.type = "button";
          iconBtn.className = "column-filter-icon";
          iconBtn.title = "Filter dan urutkan " + label;
          iconBtn.setAttribute("aria-label", "Filter dan urutkan " + label);
          iconBtn.innerHTML = '<i class="fa-solid fa-filter"></i>';
          const popup = document.createElement("div");
          popup.className = "column-filter-popup";
          popup.innerHTML = `
            <div class="column-popup-title">${label.replace(/</g,"&lt;").replace(/>/g,"&gt;")}</div>
            <button type="button" class="column-popup-action sort-asc"><i class="fa-solid fa-arrow-up-short-wide"></i><span>Urutkan A → Z / terkecil</span></button>
            <button type="button" class="column-popup-action sort-desc"><i class="fa-solid fa-arrow-down-wide-short"></i><span>Urutkan Z → A / terbesar</span></button>
            <div class="column-popup-divider"></div>
            <label class="column-popup-label">Cari nilai pada kolom ini</label>
            <input type="search" class="column-popup-search" placeholder="Ketik untuk mencari..." autocomplete="off">
            <label class="column-popup-label">Saring berdasarkan nilai</label>`;
          popup.appendChild(select);
          const clear = document.createElement("button");
          clear.type = "button";
          clear.className = "column-popup-clear";
          clear.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Hapus filter kolom';
          popup.appendChild(clear);
          tools.append(title, iconBtn, popup);

          const popupSearch = popup.querySelector(".column-popup-search");
          if (popupSearch) {
            popupSearch.addEventListener("input", () => {
              const term = popupSearch.value.trim().toLocaleLowerCase("id");
              Array.from(select.options).forEach(option => {
                option.hidden = option.value !== "" &&
                  !option.textContent.toLocaleLowerCase("id").includes(term);
              });
              // Jika nilai terpilih tidak cocok dengan pencarian, tetap pertahankan pilihan aktif.
              const selected = select.options[select.selectedIndex];
              if (selected) selected.hidden = false;
            });
          }

          iconBtn.addEventListener("click", (event) => {
            event.stopPropagation();
            table.querySelectorAll(".column-filter-popup.open").forEach(other => {
              if (other !== popup) other.classList.remove("open");
            });
            popup.classList.toggle("open");
            if (popup.classList.contains("open")) {
              popup.style.position = "fixed";
              popup.style.right = "auto";
              const rect = iconBtn.getBoundingClientRect();
              const width = Math.min(270, window.innerWidth - 20);
              popup.style.width = width + "px";
              const left = Math.max(10, Math.min(rect.right - width, window.innerWidth - width - 10));
              const estimatedHeight = Math.min(popup.scrollHeight || 320, window.innerHeight - 20);
              let top = rect.bottom + 8;
              if (top + estimatedHeight > window.innerHeight - 10) top = Math.max(10, rect.top - estimatedHeight - 8);
              popup.style.left = left + "px";
              popup.style.top = top + "px";
              popup.style.maxHeight = "calc(100vh - 20px)";
              popup.style.overflowY = "auto";
              const searchInput = popup.querySelector(".column-popup-search");
              if (searchInput) { searchInput.value = ""; searchInput.focus(); }
              Array.from(select.options).forEach(option => option.hidden = false);
            }
          });
          popup.querySelector(".sort-asc").addEventListener("click", () => {
            const c = Number(select.dataset.filterCol);
            procurementSortColumn = c; procurementSortDirection = "asc";
            popup.classList.remove("open"); renderTable();
          });
          popup.querySelector(".sort-desc").addEventListener("click", () => {
            const c = Number(select.dataset.filterCol);
            procurementSortColumn = c; procurementSortDirection = "desc";
            popup.classList.remove("open"); renderTable();
          });
          clear.addEventListener("click", () => {
            select.value = "";
            procurementColumnFilters[select.dataset.filterCol] = "";
            popup.classList.remove("open"); renderTable();
          });
        }

        const col = Number(select.dataset.filterCol);
        const field = procurementColumnFields[col];
        const previous = select.value || procurementColumnFilters[col] || "";
        const values = field ? [...new Set((procurementFilteredData || []).map(row => String(row[field] ?? "").trim()).filter(Boolean))]
          .sort((a,b) => a.localeCompare(b, "id", {numeric:true, sensitivity:"base"})) : [];
        select.innerHTML = '<option value="">Semua nilai</option>' + values.map(value =>
          `<option value="${String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}">${String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}</option>`
        ).join("");
        select.value = values.includes(previous) ? previous : "";
        procurementColumnFilters[col] = select.value;
        select.onchange = () => {
          procurementColumnFilters[col] = select.value;
          renderTable();
        };

        const iconBtn = tools.querySelector(".column-filter-icon");
        const active = Boolean(procurementColumnFilters[col]);
        const sorted = procurementSortColumn === col;
        if (iconBtn) {
          iconBtn.classList.toggle("is-filtered", active);
          iconBtn.classList.toggle("is-sorted", sorted);
          iconBtn.innerHTML = sorted
            ? (procurementSortDirection === "asc" ? '<i class="fa-solid fa-arrow-up-short-wide"></i>' : '<i class="fa-solid fa-arrow-down-wide-short"></i>')
            : '<i class="fa-solid fa-filter"></i>';
        }
      });

      if (!document.documentElement.dataset.procurementPopupCloseBound) {
        document.addEventListener("click", event => {
          if (!event.target.closest("#procurementTable .column-head-tools")) {
            document.querySelectorAll("#procurementTable .column-filter-popup.open").forEach(p => p.classList.remove("open"));
          }
        });
        document.documentElement.dataset.procurementPopupCloseBound = "1";
      }
    }

    function getProcurementTableDisplayData() {
      let rows = (procurementFilteredData || []).filter(row => Object.entries(procurementColumnFilters).every(([col, selected]) => {
        if (!selected) return true;
        const field = procurementColumnFields[Number(col)];
        return field && String(row[field] ?? "").trim() === selected;
      }));
      if (procurementSortColumn >= 0) {
        const field = procurementColumnFields[procurementSortColumn];
        rows = [...rows].sort((a,b) => {
          const av = procurementCellValue(a, field), bv = procurementCellValue(b, field);
          let result;
          if (typeof av === "number" && typeof bv === "number") result = av - bv;
          else result = String(av).localeCompare(String(bv), "id", {numeric:true, sensitivity:"base"});
          return procurementSortDirection === "asc" ? result : -result;
        });
      }
      return rows;
    }

    function resetProcurementColumnFilters() {
      Object.keys(procurementColumnFilters).forEach(key => procurementColumnFilters[key] = "");
      procurementSortColumn = -1;
      procurementSortDirection = "asc";
      document.querySelectorAll("#procurementTable .column-filter").forEach(select => select.value = "");
      document.querySelectorAll("#procurementTable .column-filter-icon").forEach(el => {
        el.classList.remove("is-filtered","is-sorted");
        el.innerHTML = '<i class="fa-solid fa-filter"></i>';
      });
      renderTable();
    }

    function renderTable() { 
  setupProcurementColumnFilters();
  const displayData = getProcurementTableDisplayData();
  const tbody = document.getElementById("tableBody"); 
  tbody.innerHTML = ""; 
 
  document.getElementById("rowCount").innerText = displayData.length;

  // Perbarui total berdasarkan data yang sedang tampil setelah filter.
  renderProcurementTotals(displayData); 
 
  if (displayData.length === 0) { 
    tbody.innerHTML = ` 
      <tr> 
        <td colspan="19" class="text-center py-6 text-slate-400">
          Tidak ada data pengadaan yang sesuai filter.
        </td> 
      </tr> 
    `; 
    return; 
  }

      displayData.forEach((row, idx) => {
        const tr = document.createElement("tr");
        tr.className = "hover:bg-slate-800/50 transition";

        // Badges Status Work
        let workBadge = 'bg-slate-700 text-slate-300';
        if (row.STATUS_PEKERJAAN === 'DONE') workBadge = 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
        else if (row.STATUS_PEKERJAAN === 'PROGRES') workBadge = 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30';
        else if (row.STATUS_PEKERJAAN === 'PENDING') workBadge = 'bg-red-500/20 text-red-400 border border-red-500/30';
        else if (row.STATUS_PEKERJAAN === 'PROSES PENCAIRAN HARGA') workBadge = 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30';

        // Badges Status Cair
        let cairBadge = row.STATUS_PENCAIRAN === 'CAIR TAGIHAN' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300';

        // Link PDF Google Drive
        let linkDriveHtml = `<span class="text-slate-600">-</span>`;
        if (row.LINK_BERKAS_PDF && row.LINK_BERKAS_PDF.startsWith("http")) {
          linkDriveHtml = `
            <a href="${row.LINK_BERKAS_PDF}" target="_blank" class="px-2.5 py-1 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg font-semibold inline-flex items-center gap-1">
              <i class="fa-solid fa-file-pdf"></i>
              <span>klik disini</span>
            </a>
          `;
        }

        tr.innerHTML = `
          <td class="px-3 py-3 text-center font-bold text-slate-400">${idx + 1}</td>
          <td class="px-3 py-3 font-semibold text-slate-200"style="width: 170px; max-width: 170px; white-space: normal; overflow-wrap: break-word;">${row.BIDANG || '-'}</td>
          <td class="px-3 py-3 text-slate-300"style="width: 190px; max-width: 190px; white-space: normal; overflow-wrap: break-word;">${row.BAGIAN || '-'}</td>
          <td class="px-3 py-3 text-slate-400">${row.TIMELINE || '-'}</td>
          <td class="px-3 py-3 text-slate-200 font-medium align-top leading-5 min-w-[350px] w-[350px]">${row.RENCANA_ANGGARAN_KERJA || '-'}</td>
          <td class="px-3 py-3 text-right font-medium text-blue-300 whitespace-nowrap">${formatRupiah(row.NOMINAL_ANGGARAN)}</td>
          <td class="px-3 py-3 text-right font-medium text-amber-300 whitespace-nowrap">${formatRupiah(row.NOMINAL_DIAJUKAN)}</td>
          <td class="px-3 py-3 text-right font-bold text-emerald-400 whitespace-nowrap">${formatRupiah(row.REALISASI)}</td>
          <td class="px-3 py-3 text-right font-medium text-purple-300 whitespace-nowrap">${formatRupiah(row.EFISIENSI)}</td>
          <td class="px-3 py-3 text-center whitespace-nowrap min-w-[140px]">
            <span class="px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide ${workBadge}">
              ${row.STATUS_PEKERJAAN || '-'}
            </span>
          </td>
          <td class="px-3 py-3 text-center whitespace-nowrap text-slate-300 min-w-[150px]
          ">${formatTanggalIndonesia(row.TGL_SELESAI_PEKERJAAN)}</td>
          <td class="px-3 py-3 text-center whitespace-nowrap min-w-[140px]">
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${cairBadge}">
              ${row.STATUS_PENCAIRAN || '-'}
            </span>
          </td>
          <td class="px-3 py-3 text-center whitespace-nowrap text-slate-300 min-w-[145px]">${formatTanggalIndonesia(row.TANGGAL_PENCAIRAN)}</td>
          <td class="px-3 py-3 font-medium text-slate-300"
          style="width: 240px; max-width: 240px; white-space: normal; word-break: break-word;"> ${row.VENDOR || '-'}</td>
          <td class="px-3 py-3 text-center whitespace-nowrap">
            <span class="px-2.5 py-1 rounded-lg bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 font-semibold">
            ${row.PERIODE_THN || '-'}</span></td>
          <td class="px-3 py-3 text-slate-300" style="width:250px; max-width:250px; white-space:normal; overflow-wrap:break-word;">${row.KETERANGAN || '-'}
          </td>
          <td class="px-3 py-3 text-center whitespace-nowrap min-w-[120px]">
            ${(() => {
              const databaseStatus = String(row.DATABASE || '').trim().toUpperCase();

              if (databaseStatus === 'DONE') {
                return `
                  <span class="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-lg
                    bg-emerald-500/15 text-emerald-300 border border-emerald-400/30
                    font-bold shadow-[0_0_10px_rgba(34,211,154,0.12)]">
                    <i class="fa-solid fa-circle-check text-[9px]"></i> DONE
                  </span>
                `;
              }

              if (databaseStatus === 'PENDING') {
                return `
                  <span class="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-lg
                    bg-orange-500/15 text-orange-300 border border-orange-400/30
                    font-bold shadow-[0_0_10px_rgba(255,159,67,0.12)]">
                    <i class="fa-solid fa-clock text-[9px]"></i> PENDING
                  </span>
                `;
              }

              return `
                <span class="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-lg
                  bg-slate-500/15 text-slate-300 border border-slate-400/20 font-semibold">
                  ${row.DATABASE || '-'}
                </span>
              `;
            })()}
          </td>
          <td class="px-3 py-3 text-center">${linkDriveHtml}</td>
          <td class="px-3 py-3 text-center">
            <div class="flex items-center justify-center gap-1.5">
              <button onclick="editRecord(${row.ROW_INDEX})" class="p-1.5 bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 rounded-lg" title="Edit Data">
                <i class="fa-solid fa-pen-to-square"></i>
              </button>
              <button onclick="deleteRecord(${row.ROW_INDEX})" class="p-1.5 bg-red-600/30 hover:bg-red-600/50 text-red-300 rounded-lg" title="Hapus Data">
                <i class="fa-solid fa-trash"></i>
              </button>
            </div>
          </td>
        `;

        tbody.appendChild(tr);
      });
    }

    // Modal Form Functions
    function openModalForm(editData = null) {
      const modal = document.getElementById("modalForm");
      const title = document.getElementById("modalTitle");
      const form = document.getElementById("procurementForm");

      form.reset();

      if (editData) {
        title.innerHTML = '<i class="fa-solid fa-pen-to-square text-blue-400"></i> Edit Data Pengadaan';
        document.getElementById("formRowIndex").value = editData.ROW_INDEX;
        document.getElementById("formId").value = editData.ID || "";
        document.getElementById("formNo").value = editData.NO || "";
        document.getElementById("formLevel").value =
          editData.LEVEL ||
          (String(editData.KATEGORI || "").trim().toUpperCase() === "YAYASAN"
            ? "YAYASAN"
            : "DIREKTORAT PENDIDIKAN");

        document.getElementById("formSubBagian").value = editData.SUB_BAGIAN || "PENGADAAN";
        document.getElementById("formBudget").value = editData.BUDGET_NON_BUDGET || "BUDGET";

        updateLevelDependentFields({
          bidang: editData.BIDANG || "",
          bagian: editData.BAGIAN || "",
          periode: editData.PERIODE_THN || "",
          kategori: editData.KATEGORI || ""
        });

        document.getElementById("formTimeline").value = editData.TIMELINE || "JANUARI";
        document.getElementById("formRencana").value = editData.RENCANA_ANGGARAN_KERJA || "";
        document.getElementById("formNominalAnggaran").value = editData.NOMINAL_ANGGARAN || 0;
        document.getElementById("formTanggalPPA").value = editData.TANGGAL_PPA || "";
        document.getElementById("formNominalDiajukan").value = editData.NOMINAL_DIAJUKAN || 0;
        document.getElementById("formRealisasi").value = editData.REALISASI || 0;
        document.getElementById("formStatusPekerjaan").value = editData.STATUS_PEKERJAAN || "PROGRES";
        document.getElementById("formTglSelesaiWork").value = editData.TGL_SELESAI_PEKERJAAN || "";
        document.getElementById("formStatusPencairan").value = editData.STATUS_PENCAIRAN || "PROSES";
        document.getElementById("formTanggalPencairan").value = editData.TANGGAL_PENCAIRAN || "";
        document.getElementById("formLinkPDF").value = editData.LINK_BERKAS_PDF || "";
        document.getElementById("formVendor").value = editData.VENDOR || "";
        document.getElementById("formDatabase").value = editData.DATABASE || "PENDING";
        document.getElementById("formKategori").value = editData.KATEGORI || "DIREKTORAT PENDIDIKAN";
        document.getElementById("formJenisPengadaan").value = editData.JENIS_PENGADAAN || "PENYEDIA";
        document.getElementById("formKeterangan").value = editData.KETERANGAN || "";
      } else {
        title.innerHTML = '<i class="fa-solid fa-file-circle-plus text-emerald-400"></i> Form Input Data Pengadaan';
        document.getElementById("formRowIndex").value = "";
        updateBagianOptions();
      }

      modal.classList.remove("hidden");
    }

    function closeModalForm() {
      document.getElementById("modalForm").classList.add("hidden");
    }

    function editRecord(rowIndex) {
      const item = rawData.find(r => r.ROW_INDEX === rowIndex);
      if (item) {
        openModalForm(item);
      }
    }

    function deleteRecord(rowIndex) {
      if (confirm("Apakah Anda yakin ingin menghapus data pengadaan ini?")) {
        procurementApi("delete", { rowIndex: Number(rowIndex), token: getProcurementApiToken() })
          .then(function(res) {
            alert(res.message || "Data pengadaan berhasil dihapus.");
            loadAllData();
          })
          .catch(function(err) {
            alert("Gagal menghapus: " + err.message);
          });
      }
    }

    function handleSaveRecord(e) {
      e.preventDefault();

      const level = document.getElementById("formLevel")?.value || "";
      const bidang = document.getElementById("formBidang")?.value || "";
      const bagian = document.getElementById("formBagian")?.value || "";
      const periode = document.getElementById("formPeriodeThn")?.value || "";
      const kategori = document.getElementById("formKategori")?.value || "";

      if (!level) {
        alert("Level wajib dipilih terlebih dahulu.");
        document.getElementById("formLevel")?.focus();
        return;
      }

      if (!bidang || !bagian || !periode || !kategori) {
        alert("Bidang, Bagian, Periode Thn, dan Kategori wajib dipilih.");
        return;
      }

      const btn = document.getElementById("btnSaveForm");
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Menyimpan...';

      const rowIndex = document.getElementById("formRowIndex").value;
      const formData = {
        ID: document.getElementById("formId").value,
        NO: document.getElementById("formNo").value,
        LEVEL: document.getElementById("formLevel").value,
        SUB_BAGIAN: document.getElementById("formSubBagian").value,
        BUDGET_NON_BUDGET: document.getElementById("formBudget").value,
        BIDANG: document.getElementById("formBidang").value,
        BAGIAN: document.getElementById("formBagian").value,
        TIMELINE: document.getElementById("formTimeline").value,
        RENCANA_ANGGARAN_KERJA: document.getElementById("formRencana").value,
        NOMINAL_ANGGARAN: document.getElementById("formNominalAnggaran").value,
        TANGGAL_PPA: document.getElementById("formTanggalPPA").value,
        NOMINAL_DIAJUKAN: document.getElementById("formNominalDiajukan").value,
        REALISASI: document.getElementById("formRealisasi").value,
        STATUS_PEKERJAAN: document.getElementById("formStatusPekerjaan").value,
        TGL_SELESAI_PEKERJAAN: document.getElementById("formTglSelesaiWork").value,
        STATUS_PENCAIRAN: document.getElementById("formStatusPencairan").value,
        TANGGAL_PENCAIRAN: document.getElementById("formTanggalPencairan").value,
        LINK_BERKAS_PDF: document.getElementById("formLinkPDF").value,
        VENDOR: document.getElementById("formVendor").value,
        DATABASE: document.getElementById("formDatabase").value,
        KATEGORI: document.getElementById("formKategori").value,
        JENIS_PENGADAAN: document.getElementById("formJenisPengadaan").value,
        PERIODE_THN: document.getElementById("formPeriodeThn").value,
        KETERANGAN: document.getElementById("formKeterangan").value

      };

      const handlerSuccess = function(res) {
        btn.disabled = false;
        btn.innerHTML = 'Simpan Data';
        closeModalForm();
        alert(res.message);
        loadAllData();
      };

      const handlerError = function(err) {
        btn.disabled = false;
        btn.innerHTML = 'Simpan Data';
        alert("Gagal menyimpan data: " + err.message);
      };

      const saveRequest = rowIndex
        ? procurementApi("update", { rowIndex: Number(rowIndex), formData: formData, token: getProcurementApiToken() })
        : procurementApi("save", { formData: formData, token: getProcurementApiToken() });

      saveRequest.then(handlerSuccess).catch(handlerError);
    }
    
  // =========================================
// SINKRONISASI SCROLLBAR ATAS & TABEL
// =========================================

function initTableScrollbar() {

  const topScroll = document.getElementById("topTableScroll");
  const topInner = document.getElementById("topTableScrollInner");
  const tableScroll = document.getElementById("tableScroll");
  const table = document.getElementById("procurementTable");

  if (!topScroll || !topInner || !tableScroll || !table) {
    return;
  }

  function updateScrollbar() {

    // Ambil lebar asli tabel
    const tableWidth = table.getBoundingClientRect().width;

    // Pastikan scrollbar atas sama persis dengan lebar tabel
    topInner.style.width = Math.ceil(tableWidth) + "px";
  }

  // ==============================
  // SCROLL ATAS → TABEL
  // ==============================
  topScroll.addEventListener("scroll", function () {
    tableScroll.scrollLeft = topScroll.scrollLeft;
  });

  // ==============================
  // TABEL → SCROLL ATAS
  // ==============================
  tableScroll.addEventListener("scroll", function () {
    topScroll.scrollLeft = tableScroll.scrollLeft;
  });

  // Hitung pertama kali
  updateScrollbar();

  // Hitung ulang setelah data selesai dimuat
  setTimeout(updateScrollbar, 100);
  setTimeout(updateScrollbar, 500);
  setTimeout(updateScrollbar, 1000);
  setTimeout(updateScrollbar, 2000);

  window.addEventListener("resize", updateScrollbar);
}


// Jalankan saat halaman siap
if (document.readyState === "loading") {

  document.addEventListener("DOMContentLoaded", initTableScrollbar);

} else {

  initTableScrollbar();

}

  

    // =====================================================
    // SIDEBAR COLLAPSE / EXPAND — FINAL
    // =====================================================
    function setSidebarState(collapsed) {
      const layout = document.querySelector('.app-layout');
      const toggle = document.getElementById('sidebarToggle');
      if (!layout) return;

      layout.classList.toggle('sidebar-collapsed', !!collapsed);

      localStorage.setItem(
        'procurementSidebarCollapsed',
        collapsed ? '1' : '0'
      );

      if (toggle) {
        const icon = toggle.querySelector('i');
        if (icon) {
          icon.className = collapsed
            ? 'fa-solid fa-chevron-right'
            : 'fa-solid fa-chevron-left';
        }

        toggle.title = collapsed
          ? 'Buka Sidebar'
          : 'Tutup Sidebar';

        toggle.setAttribute(
          'aria-label',
          collapsed ? 'Buka sidebar' : 'Tutup sidebar'
        );
      }

      // Beri waktu CSS transition selesai agar Chart.js menghitung
      // ulang lebar canvas setelah area konten berubah.
      setTimeout(function() {
        window.dispatchEvent(new Event('resize'));
      }, 320);
    }

    function toggleSidebar() {
      const layout = document.querySelector('.app-layout');
      if (!layout) return;

      const collapsed = !layout.classList.contains('sidebar-collapsed');
      setSidebarState(collapsed);
    }

    function restoreSidebarState() {
      const saved = localStorage.getItem(
        'procurementSidebarCollapsed'
      );

      // Default: sidebar terbuka.
      setSidebarState(saved === '1');
    }

    // Jalankan setelah DOM siap.
    document.addEventListener('DOMContentLoaded', function() {
      restoreSidebarState();
    });




    // =====================================================
    // HEADER SESSION INFO
    // Username mengikuti akun yang berhasil login.
    // Tanggal dan jam mengikuti waktu WIB (Asia/Jakarta).
    // =====================================================
    function updateHeaderSessionInfo() {
      const usernameEl = document.getElementById("headerUsername");
      const roleEl = document.getElementById("headerUserRole");
      const dateEl = document.getElementById("headerDate");
      const timeEl = document.getElementById("headerTime");
      if (!usernameEl || !dateEl || !timeEl) return;

      const username =
        sessionStorage.getItem("procurement_username") ||
        localStorage.getItem("procurement_display_name") ||
        "Alfin Dimas";

      const role =
        localStorage.getItem("procurement_user_role") ||
        "Staff Procurement";

      usernameEl.textContent = username;
      if (roleEl) roleEl.textContent = role;

      // Pulihkan foto profil yang pernah dipilih pada browser ini.
      const photo = localStorage.getItem("procurement_profile_photo");
      const avatar = document.getElementById("headerAvatarButton");
      const avatarImg = document.getElementById("headerAvatarImage");
      if (photo && avatar && avatarImg) {
        avatarImg.src = photo;
        avatar.classList.add("has-photo");
      }

      const now = new Date();
      const dateText = new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "long",
        year: "numeric"
      }).format(now);

      const timeText = new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).format(now);

      dateEl.textContent = dateText;
      timeEl.textContent = timeText + " WIB";
    }

    function openProfileEditor() {
      const modal = document.getElementById("profileEditorBackdrop");
      const roleInput = document.getElementById("profileRoleInput");
      const previewName = document.getElementById("profilePreviewName");
      if (!modal) return;

      const username =
        sessionStorage.getItem("procurement_username") ||
        localStorage.getItem("procurement_display_name") ||
        "Alfin Dimas";
      const role =
        localStorage.getItem("procurement_user_role") ||
        document.getElementById("headerUserRole")?.textContent ||
        "Staff Procurement";

      if (roleInput) roleInput.value = role;
      if (previewName) previewName.textContent = username;

      const photo = localStorage.getItem("procurement_profile_photo");
      const preview = document.getElementById("profilePreviewAvatar");
      const previewImg = document.getElementById("profilePreviewImage");
      if (photo && preview && previewImg) {
        previewImg.src = photo;
        preview.classList.add("has-photo");
      } else if (preview) {
        preview.classList.remove("has-photo");
      }

      modal.classList.add("show");
      setTimeout(() => roleInput?.focus(), 50);
    }

    function closeProfileEditor(event) {
      if (event && event.target !== event.currentTarget) return;
      document.getElementById("profileEditorBackdrop")?.classList.remove("show");
    }

    function handleProfilePhoto(event) {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        alert("Silakan pilih file gambar.");
        return;
      }

      const reader = new FileReader();
      reader.onload = function(e) {
        const dataUrl = e.target.result;
        localStorage.setItem("procurement_profile_photo", dataUrl);

        const headerAvatar = document.getElementById("headerAvatarButton");
        const headerImg = document.getElementById("headerAvatarImage");
        if (headerAvatar && headerImg) {
          headerImg.src = dataUrl;
          headerAvatar.classList.add("has-photo");
        }

        const preview = document.getElementById("profilePreviewAvatar");
        const previewImg = document.getElementById("profilePreviewImage");
        if (preview && previewImg) {
          previewImg.src = dataUrl;
          preview.classList.add("has-photo");
        }
      };
      reader.readAsDataURL(file);

      // Izinkan memilih file yang sama lagi.
      event.target.value = "";
    }

    function saveProfileSettings() {
      const roleInput = document.getElementById("profileRoleInput");
      const role = (roleInput?.value || "").trim();

      if (!role) {
        alert("Jabatan tidak boleh kosong.");
        roleInput?.focus();
        return;
      }

      localStorage.setItem("procurement_user_role", role);
      updateHeaderSessionInfo();
      closeProfileEditor();
    }

    document.addEventListener("DOMContentLoaded", function() {
      updateHeaderSessionInfo();
      setInterval(updateHeaderSessionInfo, 1000);
    });
  


(function(){
  function updateCommandCenterV2(){
    const data=Array.isArray(arguments[0])?arguments[0]:[];
    if(!data.length) return;
    const norm=v=>String(v??'').trim().toUpperCase();
    const n=v=>{const x=Number(String(v??0).replace(/[^0-9.-]/g,''));return Number.isFinite(x)?x:0};
    const done=data.filter(d=>['DONE','SELESAI'].includes(norm(d.STATUS_PEKERJAAN))).length;
    const process=data.filter(d=>['PROGRES','PROSES','PROSES PENCAIRAN HARGA'].includes(norm(d.STATUS_PEKERJAAN))).length;
    const pending=Math.max(0,data.length-done-process);
    const total=Math.max(data.length,1);
    const set=(id,v)=>{const e=document.getElementById(id);if(e)e.textContent=v};
    set('pipelineTotal',data.length.toLocaleString('id-ID')+' ITEM');set('pipelineDone',done);set('pipelineProcess',process);set('pipelinePending',pending);
    const widths=[done/total*100,process/total*100,pending/total*100];
    ['pipelineDoneBar','pipelineProcessBar','pipelinePendingBar'].forEach((id,i)=>{const e=document.getElementById(id);if(e)e.style.width=widths[i]+'%'});
    const realization=data.reduce((a,d)=>a+n(d.REALISASI),0);const budget=data.reduce((a,d)=>a+n(d.NOMINAL_ANGGARAN),0);const pct=budget?realization/budget*100:0;
    const cair=data.filter(d=>norm(d.STATUS_PENCAIRAN)==='CAIR TAGIHAN').length;const cairPct=cair/total*100;
    set('intelRealizationValue',pct.toFixed(1)+'%');set('intelPaymentValue',cairPct.toFixed(1)+'%');set('intelDatabaseValue',Math.min(100,(done/total*100)+(data.length?2:0)).toFixed(0)+'%');
    set('intelPulseTitle', data.length+' procurement item aktif');
    set('intelPulseText', done+' selesai • '+process+' dalam proses • '+pending+' perlu perhatian');
  }
  window.updateCommandCenterV2=updateCommandCenterV2;
  document.addEventListener('DOMContentLoaded',()=>setTimeout(()=>{try{updateCommandCenterV2([])}catch(e){}},700));
})();



(function(){
  /* =========================================================
     ASISTEN HITUNG PROCUREMENT — UNIVERSAL / NATURAL QUERY
     - Mencari seluruh DATA PROCUREMENT, bukan hanya baris yang
       sedang terlihat setelah filter tabel.
     - Mencari ke SEMUA KOLOM.
     - Memahami kondisi positif/negatif: "sudah cair tagihan"
       dan "belum cair tagihan".
     - Memahami rentang sekolah: "SDIT sampai SMKI".
     - Menghitung semua T1, T2, T3, T4, T10, dst yang ditemukan.
     - Menghitung Anggaran, Diajukan, Realisasi, Efisiensi.
  ========================================================= */

  const money = value => 'Rp ' + (Number(value) || 0).toLocaleString('id-ID');

  const normalize = value => String(value ?? '')
    .toUpperCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[\u2018\u2019]/g,"'")
    .replace(/[^A-Z0-9/.-]+/g,' ')
    .replace(/\s+/g,' ')
    .trim();

  const fieldLabels = {
    NO:'No', BIDANG:'Bidang', BAGIAN:'Bagian', TIMELINE:'Timeline',
    RENCANA_ANGGARAN_KERJA:'Rencana Anggaran Kerja', NOMINAL_ANGGARAN:'Nominal Anggaran',
    NOMINAL_DIAJUKAN:'Nominal Diajukan', NOMINAL_DIAJUKAN_PPA:'Nominal Diajukan',
    REALISASI:'Realisasi', EFISIENSI:'Efisiensi', STATUS_PEKERJAAN:'Status Work',
    TGL_SELESAI_PEKERJAAN:'Tgl Selesai', STATUS_PENCAIRAN:'Status Cair',
    TANGGAL_PENCAIRAN:'Tanggal Pencairan', VENDOR:'Vendor', PERIODE_THN:'Periode Thn',
    KETERANGAN:'Keterangan', DATABASE:'Database', KATEGORI:'Kategori',
    JENIS_PENGADAAN:'Jenis Pengadaan', SUB_BAGIAN:'Sub Bagian', BUDGET_NON_BUDGET:'Budget/Non Budget',
    LINK_BERKAS_PDF:'Berkas PDF', TANGGAL_PPA:'Tanggal PPA', ID:'ID', ROW_INDEX:'Row Index'
  };

  // Urutan jenjang yang memang tersedia pada master data file ini.
  const pendidikanRange = ['TKIT','SDIT','SMPIT','SMAI','SMKI'];

  const stopWords = new Set([
    'TOLONG','MOHON','BISA','BISAKAH','COBA','SAYA','AKU','KAMU','ANDA',
    'HITUNGKAN','HITUNG','JUMLAHKAN','JUMLAH','TOTAL','BERAPA','SIH','YA','YAH','DONG','DEH','NIH',
    'INI','ITU','YANG','SUDAH','TELAH','ADALAH','UNTUK','DARI','PADA','DI','KE','DAN','ATAU','DENGAN','DALAM',
    'DATA','DATANYA','PENGADAAN','PROCUREMENT','SEMUA','ITEM','ITEMNYA','ADA','SEBANYAK','BANYAK',
    'NILAI','NOMINAL','HARGA','BIAYA','ANGGARAN','ANGGARANYA','ANGGARANNYA','TOTALNYA','BERAPA SIH',
    'MAU','MINTA','TOLONG','KIRA','KIRANYA','JADI','SELAIN','JUGA','DLL','DAN LAIN LAIN'
  ]);

  function getAllProcurementData(){
    try {
      if (Array.isArray(window.rawData) && window.rawData.length) return window.rawData;
      if (Array.isArray(rawData) && rawData.length) return rawData;
    } catch(e){}
    try {
      if (Array.isArray(window.procurementFilteredData)) return window.procurementFilteredData;
      if (Array.isArray(procurementFilteredData)) return procurementFilteredData;
    } catch(e){}
    return [];
  }

  function parseNominal(value){
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    let s = String(value ?? '').trim();
    if (!s) return 0;
    s = s.replace(/Rp/gi,'').replace(/\s/g,'');
    // Format Indonesia: 3.613.386.945 atau 3.613.386.945,50
    if (s.includes('.') && s.includes(',')) s = s.replace(/\./g,'').replace(',','.');
    else if (s.includes('.')) s = s.replace(/\./g,'');
    else if (s.includes(',')) s = s.replace(',','.');
    s = s.replace(/[^0-9.-]/g,'');
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }

  // T1, T2, T3, T10, T20, dst — tidak dibatasi.
  const tokenRegex = /\b(T\d+)\s*(?:[.:=\/\-]\s*)?(\d+(?:\.\d{3})*(?:,\d+)?|\d+)\b/gi;
  function extractTValues(text){
    const totals = {};
    let m;
    tokenRegex.lastIndex = 0;
    while ((m = tokenRegex.exec(String(text || ''))) !== null) {
      const type = m[1].toUpperCase();
      totals[type] = (totals[type] || 0) + parseNominal(m[2]);
    }
    return totals;
  }

  function rowSearchText(row){
    return Object.entries(row || {})
      .filter(([key]) => key !== 'ROW_INDEX')
      .map(([key,value]) => {
        const label = fieldLabels[key] || key;
        if (value === null || value === undefined) return '';
        if (typeof value === 'object') {
          try { value = JSON.stringify(value); } catch(e){ value = String(value); }
        }
        return `${label} ${value}`;
      }).join(' ');
  }

  function compact(s){ return normalize(s).replace(/[^A-Z0-9]+/g,''); }

  // Beberapa variasi penulisan yang sering terjadi di data/pertanyaan.
  const aliases = new Map([
    ['ANGGRAN','ANGGARAN'],['ANGGARANYA','ANGGARAN'],['ANGGARNYA','ANGGARAN'],
    ['ANGGARANNYA','ANGGARAN'],['REALISASIANYA','REALISASI'],['CAIR','CAIR'],
    ['SD','SDIT']
  ]);

  function canonicalTerm(t){
    const n = normalize(t);
    return aliases.get(n) || n;
  }

  function detectRange(query){
    const q = normalize(query);
    // Contoh: "SDIT sampai SMKI", "SDIT s/d SMKI", "SDIT - SMKI"
    const m = q.match(/\b(TKIT|SDIT|SMPIT|SMAI|SMKI)\b\s*(?:SAMPAI|S\/D|SD|HINGGA|KE|-)\s*\b(TKIT|SDIT|SMPIT|SMAI|SMKI)\b/);
    if (!m) return null;
    const a = pendidikanRange.indexOf(m[1]);
    const b = pendidikanRange.indexOf(m[2]);
    if (a < 0 || b < 0) return null;
    const lo = Math.min(a,b), hi = Math.max(a,b);
    return pendidikanRange.slice(lo,hi+1);
  }

  function parseQuery(query){
    const q0 = normalize(query);
    const range = detectRange(q0);

    // Status positif/negatif dibuat sebagai kondisi khusus, bukan token AND biasa.
    const positiveCair = /(?:SUDAH|TELAH|YANG\s+)?CAIR\s+TAGIHAN|STATUS\s+(?:CAIR|PENCAIRAN)\s+CAIR/.test(q0);
    const negativeCair = /(?:BELUM|TIDAK|BLM)\s+(?:CAIR\s+TAGIHAN|CAIR|TERBAYAR)|BELUM\s+CAIR\s+TAGIHAN/.test(q0);

    const requestedTypes = [...new Set((q0.match(/\bT\d+\b/g) || []))];
    const metrics = [];
    if (requestedTypes.length) metrics.push('t');
    if (/ANGGARAN|ANGGRA|ANGGAR|RAB|PAGU/.test(q0)) metrics.push('anggaran');
    if (/DIAJUKAN|PPA/.test(q0)) metrics.push('diajukan');
    if (/REALISASI|TERSERAP/.test(q0)) metrics.push('realisasi');
    if (/EFISIENSI|HEMAT|SELISIH/.test(q0)) metrics.push('efisiensi');
    if (!metrics.length) metrics.push('anggaran'); // default: "total ..." = nominal anggaran + T values

    // Lindungi frasa/range sebelum memecah kata.
    let q = q0;
    // Hapus frasa rentang dari token pencarian karena rentang sudah
    // ditangani khusus di rowMatches(). Kalau tidak dihapus, sistem
    // akan salah menganggap SDIT DAN SMKI harus berada pada baris yang sama.
    q = q.replace(/\b(TKIT|SDIT|SMPIT|SMAI|SMKI)\b\s*(?:SAMPAI|S\/D|HINGGA|KE|-)\s*\b(TKIT|SDIT|SMPIT|SMAI|SMKI)\b/gi, ' ');
    q = q.replace(/BELUM\s+CAIR\s+TAGIHAN/g,' ')
         .replace(/SUDAH\s+CAIR\s+TAGIHAN/g,' ')
         .replace(/TELAH\s+CAIR\s+TAGIHAN/g,' ')
         .replace(/CAIR\s+TAGIHAN/g,' ')
         .replace(/\bT\d+\b/g,' ');

    const rawTokens = q.split(/\s+/).filter(Boolean);
    const terms = [];
    for (const raw of rawTokens) {
      const t = canonicalTerm(raw);
      if (!t || stopWords.has(t) || stopWords.has(raw) || t.length < 2) continue;
      // Kata generik yang tidak layak menjadi kriteria pencarian.
      if (/^(TOTAL|ANGGARAN|NOMINAL|DIAJUKAN|REALISASI|EFISIENSI|HITUNG|JUMLAH|BERAPA)$/.test(t)) continue;
      terms.push(t);
    }

    return {
      original:q0,
      terms:[...new Set(terms)],
      range,
      positiveCair,
      negativeCair,
      requestedTypes,
      metrics
    };
  }

  function fuzzyContains(haystack, term){
    const h = normalize(haystack);
    const t = normalize(term);
    if (!t) return true;
    if (h.includes(t)) return true;
    // Coba bentuk tanpa spasi/tanda baca agar "CAIR-TAGIHAN", "SMK I", dll tetap terbaca.
    if (compact(h).includes(compact(t))) return true;
    // Toleransi typo satu karakter untuk kata >= 5 karakter.
    if (t.length >= 5) {
      const words = h.split(/\s+/);
      const distance = (a,b) => {
        if (Math.abs(a.length-b.length)>1) return 99;
        let prev=Array.from({length:b.length+1},(_,i)=>i);
        for(let i=1;i<=a.length;i++){
          const cur=[i];
          for(let j=1;j<=b.length;j++) cur[j]=Math.min(cur[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
          prev=cur;
        }
        return prev[b.length];
      };
      if (words.some(w => distance(w,t) <= 1)) return true;
    }
    return false;
  }

  function rowMatches(row, parsed){
    const status = normalize(row.STATUS_PENCAIRAN || '');
    if (parsed.negativeCair && status === 'CAIR TAGIHAN') return false;
    if (parsed.positiveCair && status !== 'CAIR TAGIHAN') return false;

    // Rentang pendidikan: cukup BAGIAN termasuk salah satu jenjang.
    if (parsed.range && parsed.range.length) {
      const bagian = normalize(row.BAGIAN || '');
      const bidang = normalize(row.BIDANG || '');
      const inRange = parsed.range.some(x => bagian === x || bagian.includes(x) || bidang === x || bidang.includes(x));
      if (!inRange) return false;
    }

    const hay = rowSearchText(row);
    return parsed.terms.every(term => fuzzyContains(hay, term));
  }

  function calculateAssistant(query){
    const data = getAllProcurementData();
    const parsed = parseQuery(query);
    const matched = data.filter(row => rowMatches(row, parsed));

    let totalAnggaran=0,totalDiajukan=0,totalRealisasi=0,totalEfisiensi=0;
    const tTotals={}, tCounts={};
    matched.forEach(row=>{
      const anggaran=parseNominal(row.NOMINAL_ANGGARAN);
      const diajukan=parseNominal(row.NOMINAL_DIAJUKAN ?? row.NOMINAL_DIAJUKAN_PPA);
      const realisasi=parseNominal(row.REALISASI);
      const efRaw=row.EFISIENSI;
      const efNum=parseNominal(efRaw);
      totalAnggaran+=anggaran; totalDiajukan+=diajukan; totalRealisasi+=realisasi;
      totalEfisiensi += (String(efRaw ?? '').trim() !== '' && Number.isFinite(efNum)) ? efNum : Math.max(0,anggaran-realisasi);
      const tv=extractTValues(row.KETERANGAN||'');
      Object.entries(tv).forEach(([type,amount])=>{tTotals[type]=(tTotals[type]||0)+amount;tCounts[type]=(tCounts[type]||0)+1;});
    });
    return {data,parsed,matched,totalAnggaran,totalDiajukan,totalRealisasi,totalEfisiensi,tTotals,tCounts};
  }

  function esc(value){return String(value??'').replace(/[&<>'"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch]));}

  function renderKeteranganCalc(){
    const input=document.getElementById('keteranganCalcInput');
    const result=document.getElementById('keteranganCalcResult');
    const context=document.getElementById('keteranganCalcContext');
    if(!result)return;
    const query=input?.value?.trim()||'';
    const data=getAllProcurementData();
    if(context) context.innerHTML=`<i class="fa-solid fa-database"></i> Membaca <b>${data.length.toLocaleString('id-ID')}</b> data procurement <b>secara keseluruhan</b> dan mencari ke <b>semua kolom</b>.`;

    if(!query){
      result.className='ket-calc-result empty';
      result.innerHTML=`<div class="ket-calc-empty-title"><i class="fa-solid fa-wand-magic-sparkles"></i> Silakan ketik apa yang ingin dicari / dijumlahkan</div><div class="ket-calc-empty-text">Contoh: <b>total buku SDIT sampai SMKI total anggarannya berapa beserta T1 T2 T3</b> atau <b>berapa total seragam yang belum cair tagihan</b>.</div>`;
      return;
    }

    const calc=calculateAssistant(query), p=calc.parsed;
    const allT=Object.keys(calc.tTotals).sort((a,b)=>Number(a.slice(1))-Number(b.slice(1)));
    const typesToShow=p.requestedTypes.length ? [...new Set([...p.requestedTypes,...allT])] : allT;

    const metricCards=[];
    if(p.metrics.includes('anggaran') || p.metrics.length===1 || !p.requestedTypes.length){
      metricCards.push(['Total Nominal Anggaran',money(calc.totalAnggaran),'fa-wallet','blue']);
    }
    if(p.metrics.includes('diajukan')) metricCards.push(['Total Nominal Diajukan',money(calc.totalDiajukan),'fa-file-invoice-dollar','orange']);
    if(p.metrics.includes('realisasi')) metricCards.push(['Total Realisasi',money(calc.totalRealisasi),'fa-circle-check','green']);
    if(p.metrics.includes('efisiensi')) metricCards.push(['Total Efisiensi',money(calc.totalEfisiensi),'fa-piggy-bank','purple']);
    metricCards.unshift(['Jumlah Data',calc.matched.length.toLocaleString('id-ID'),'fa-database','cyan']);

    let cardsHtml=metricCards.map(([label,value,icon,color])=>`<div class="ket-calc-summary-card ${color}"><div class="ket-calc-summary-icon"><i class="fa-solid ${icon}"></i></div><div class="ket-calc-summary-info"><span>${label}</span><strong>${esc(value)}</strong></div></div>`).join('');

    if(typesToShow.length){
      cardsHtml += typesToShow.map(type=>`<div class="ket-calc-summary-card purple"><div class="ket-calc-summary-icon"><i class="fa-solid fa-receipt"></i></div><div class="ket-calc-summary-info"><span>Total ${esc(type)} dari Keterangan</span><strong>${money(calc.tTotals[type]||0)}</strong><small>${(calc.tCounts[type]||0).toLocaleString('id-ID')} data mengandung ${esc(type)}</small></div></div>`).join('');
    }

    const preview=calc.matched.slice(0,8).map((row,i)=>{
      const name=row.RENCANA_ANGGARAN_KERJA||row.KETERANGAN||row.VENDOR||row.BIDANG||`Data ${i+1}`;
      return `<span class="ket-calc-match-chip"><b>${esc(row.BAGIAN||row.BIDANG||'-')}</b> ${esc(name)}</span>`;
    }).join('');

    let criteria=[];
    if(p.terms.length) criteria.push(...p.terms.map(esc));
    if(p.range) criteria.push('Jenjang: '+p.range.join(' → '));
    if(p.positiveCair) criteria.push('Status Cair = CAIR TAGIHAN');
    if(p.negativeCair) criteria.push('Status Cair ≠ CAIR TAGIHAN');
    const interpretation=criteria.length?`Kriteria yang dipahami: ${criteria.join(' + ')}`:'Pencarian umum seluruh data';

    const headline=calc.matched.length
      ? `Ditemukan <b>${calc.matched.length.toLocaleString('id-ID')} data</b> yang sesuai. Hasil dihitung dari seluruh data procurement.`
      : `Data yang sesuai belum ditemukan. Asisten akan tetap mencoba membaca seluruh kolom; periksa istilah yang digunakan pada data.`;

    result.className='ket-calc-result';
    result.innerHTML=`
      <div class="ket-calc-answer-head"><div class="ket-calc-answer-icon"><i class="fa-solid fa-sparkles"></i></div><div><div class="ket-calc-answer-title">Hasil Asisten Procurement</div><div class="ket-calc-answer-text">${headline}</div><div class="ket-calc-answer-query">${interpretation}</div></div></div>
      <div class="ket-calc-result-grid">${cardsHtml}</div>
      ${calc.matched.length?`<div class="ket-calc-match-title"><i class="fa-solid fa-list-check"></i> Contoh data yang cocok</div><div class="ket-calc-match-list">${preview||'<span class="ket-calc-match-chip">Data cocok ditemukan</span>'}</div>`:''}
      <div class="ket-calc-note"><i class="fa-solid fa-circle-info"></i> <b>Asisten tidak bergantung pada filter tabel.</b> Selama data ada di database procurement, pertanyaan dapat dicari dari <b>semua kolom</b>. "Belum cair tagihan" berarti status pencairan selain <b>CAIR TAGIHAN</b>; "SDIT sampai SMKI" dibaca sebagai rentang <b>SDIT, SMPIT, SMAI, SMKI</b>.</div>`;
  }

  window.openKeteranganCalculator=function(){
    const overlay=document.getElementById('keteranganCalcOverlay'),input=document.getElementById('keteranganCalcInput');
    if(!overlay)return; overlay.classList.add('show'); overlay.setAttribute('aria-hidden','false');
    if(input){input.value='';setTimeout(()=>input.focus(),50);} renderKeteranganCalc();
  };
  window.closeKeteranganCalculator=function(){const overlay=document.getElementById('keteranganCalcOverlay');if(!overlay)return;overlay.classList.remove('show');overlay.setAttribute('aria-hidden','true');};
  window.setKeteranganCalcQuery=function(value){const input=document.getElementById('keteranganCalcInput');if(!input)return;input.value=value;input.focus();renderKeteranganCalc();};
  window.handleKeteranganCalcInput=function(){renderKeteranganCalc();};
  window.refreshKeteranganCalculator=function(){const overlay=document.getElementById('keteranganCalcOverlay');if(overlay?.classList.contains('show'))renderKeteranganCalc();};
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeKeteranganCalculator();});
  document.addEventListener('click',e=>{const overlay=document.getElementById('keteranganCalcOverlay');if(e.target===overlay)closeKeteranganCalculator();});
})();



(function(){
  function syncReportReferencePeriods(){
    const filter=document.getElementById('reportFilterPeriode');
    const selected=filter ? (filter.options[filter.selectedIndex]?.text || filter.value || 'Semua Periode') : 'Semua Periode';
    document.querySelectorAll('#laporan .report-period-value').forEach(el=>{el.textContent=selected;});
  }
  document.addEventListener('DOMContentLoaded',function(){
    syncReportReferencePeriods();
    const filter=document.getElementById('reportFilterPeriode');
    if(filter) filter.addEventListener('change',syncReportReferencePeriods);
    const target=document.getElementById('laporan');
    if(target){target.addEventListener('click',function(e){if(e.target.closest('.report-reference-period')){const f=document.getElementById('reportFilterPeriode');if(f){f.focus();f.click();}}});}
  });
  setTimeout(syncReportReferencePeriods,600);
})();



/**
 * Cetak Rincian Data Procurement.
 * Mengambil baris yang sedang tampil setelah filter dan sorting,
 * lalu menyusun ulang dalam lembar cetak A4 landscape agar semua
 * kolom data tercetak dan header berulang pada setiap halaman.
 */
function printProcurementReport() {
  const sourceTable = document.getElementById("procurementTable");
  const sourceTotals = document.getElementById("procurementTotals");
  const countEl = document.getElementById("rowCount");

  if (!sourceTable || !sourceTotals) {
    alert("Tabel Data Procurement belum siap dicetak.");
    return;
  }

  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    alert("Jendela cetak diblokir browser. Izinkan pop-up untuk aplikasi ini, lalu klik PRINT kembali.");
    return;
  }

  const table = sourceTable.cloneNode(true);
  table.removeAttribute("id");
  table.removeAttribute("style");
  table.className = "print-table";

  // Bersihkan kontrol filter/sort dari judul kolom, pertahankan nama kolom.
  table.querySelectorAll("thead th").forEach((th, index) => {
    const label = th.querySelector(".column-head-label") ||
                  th.querySelector(".column-sort-btn");
    const title = label ? label.textContent.trim() : th.textContent.trim();
    th.replaceChildren(document.createTextNode(title));
    th.setAttribute("data-print-col", String(index));
  });

  // Kolom EDIT hanya berisi tombol aksi aplikasi, tidak diperlukan pada laporan cetak.
  table.querySelectorAll("tr").forEach(row => {
    if (row.lastElementChild) row.removeChild(row.lastElementChild);
  });

  // Hilangkan tombol/link aksi; tautan berkas tetap ditampilkan sebagai teks.
  table.querySelectorAll("tbody a").forEach(link => {
    const label = link.innerText.trim() || "Dokumen";
    link.replaceWith(document.createTextNode(label));
  });
  table.querySelectorAll("tbody button").forEach(button => {
    button.replaceWith(document.createTextNode(button.innerText.trim()));
  });

  // Ringkasan yang dicetak sama dengan total hasil filter saat tombol ditekan.
  const totals = sourceTotals.cloneNode(true);
  totals.querySelectorAll("button").forEach(el => el.remove());
  totals.querySelectorAll(".procurement-total-head > div:last-child").forEach(el => {
    const count = document.getElementById("procurementTotalCount");
    if (count) el.textContent = count.textContent;
  });
  totals.removeAttribute("id");

  const now = new Date();
  const printedAt = now.toLocaleString("id-ID", {
    day:"2-digit", month:"long", year:"numeric",
    hour:"2-digit", minute:"2-digit"
  });
  const totalRows = countEl ? countEl.textContent : "0";

  const doc = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Laporan Data Procurement</title>
<style>
  @page { size: A4 landscape; margin: 6mm 5mm 7mm; }
  * { box-sizing: border-box; }
  html, body { margin:0; padding:0; background:#fff; color:#172033;
    font-family: Arial, Helvetica, sans-serif; -webkit-print-color-adjust:exact;
    print-color-adjust:exact; }
  body { font-size:8pt; }
  .print-head { display:flex; justify-content:space-between; align-items:flex-end;
    gap:15px; padding:0 0 7px; margin-bottom:8px; border-bottom:2px solid #123b59; }
  .print-head h1 { margin:0; font-size:15pt; line-height:1.2; color:#102d46; }
  .print-head p { margin:4px 0 0; font-size:8pt; color:#526477; }
  .print-meta { text-align:right; color:#526477; font-size:8pt; white-space:nowrap; }
  #printTotals { margin-bottom:8px; padding:7px 9px; border:1px solid #b9c9d8;
    border-radius:5px; background:#f4f8fb; }
  #printTotals .procurement-total-head { margin:0 0 6px; display:flex;
    justify-content:space-between; align-items:center; }
  #printTotals .procurement-total-title { color:#123b59; font-size:9pt;
    font-weight:800; text-transform:uppercase; }
  #printTotals .procurement-total-title i { display:none; }
  #printTotals .procurement-total-count { color:#42566b; font-size:8pt; }
  #printTotals .procurement-total-grid { display:grid;
    grid-template-columns:repeat(4,minmax(0,1fr)); gap:7px; }
  #printTotals .procurement-total-card { display:block; min-width:0;
    padding:6px 8px; border:1px solid #cbd5df; border-radius:4px;
    background:#fff; box-shadow:none; }
  #printTotals .procurement-total-icon { display:none; }
  #printTotals .procurement-total-info span { display:block; color:#526477;
    font-size:7pt; font-weight:700; white-space:normal; }
  #printTotals .procurement-total-info strong { display:block; margin-top:3px;
    color:#102d46; font-size:11pt; white-space:normal; overflow:visible; }
  .table-title { margin:7px 0 5px; color:#102d46; font-size:9pt; font-weight:800; }
  /* Tabel cetak: lebar kolom dikendalikan agar BIDANG dan KETERANGAN
     tidak terjepit. Urutan kolom mengikuti tabel Data Procurement. */
  .print-table {
    width:100%;
    border-collapse:collapse;
    table-layout:fixed;
    font-size:6pt;
    color:#172033;
  }
  .print-table thead { display:table-header-group; }
  .print-table tfoot { display:table-footer-group; }
  .print-table th {
    padding:4px 3px;
    border:1px solid #8093a5;
    background:#dce8f1 !important;
    color:#102d46;
    text-align:center;
    font-size:5.5pt;
    font-weight:800;
    line-height:1.2;
    vertical-align:middle;
    white-space:normal;
    overflow-wrap:break-word;
  }
  .print-table td {
    padding:4px 3px;
    border:1px solid #b8c4ce;
    color:#172033;
    font-size:5.8pt;
    line-height:1.25;
    vertical-align:top;
    white-space:normal;
    overflow-wrap:break-word;
    word-break:normal;
  }
  .print-table tbody tr:nth-child(even) { background:#f3f6f8 !important; }
  .print-table tr { break-inside:avoid; page-break-inside:avoid; }

  /* Persentase lebar kolom (total ±99%) */
  .print-table th:nth-child(1), .print-table td:nth-child(1) { width:3%; text-align:center; }
  .print-table th:nth-child(2), .print-table td:nth-child(2) { width:7%; }
  .print-table th:nth-child(3), .print-table td:nth-child(3) { width:5%; }
  .print-table th:nth-child(4), .print-table td:nth-child(4) { width:5%; }
  .print-table th:nth-child(5), .print-table td:nth-child(5) { width:10%; }
  .print-table th:nth-child(6), .print-table td:nth-child(6),
  .print-table th:nth-child(7), .print-table td:nth-child(7),
  .print-table th:nth-child(8), .print-table td:nth-child(8) { width:5.5%; }
  .print-table th:nth-child(9), .print-table td:nth-child(9),
  .print-table th:nth-child(10), .print-table td:nth-child(10),
  .print-table th:nth-child(11), .print-table td:nth-child(11),
  .print-table th:nth-child(12), .print-table td:nth-child(12),
  .print-table th:nth-child(13), .print-table td:nth-child(13),
  .print-table th:nth-child(14), .print-table td:nth-child(14),
  .print-table th:nth-child(15), .print-table td:nth-child(15) { width:4.5%; }
  .print-table th:nth-child(16), .print-table td:nth-child(16) { width:14%; }
  .print-table th:nth-child(17), .print-table td:nth-child(17) { width:3%; }
  .print-table th:nth-child(18), .print-table td:nth-child(18) { width:4%; }

  /* Isi BIDANG dan KETERANGAN boleh turun baris, tidak dipotong/di-ellipsis. */
  .print-table th:nth-child(2), .print-table td:nth-child(2),
  .print-table th:nth-child(16), .print-table td:nth-child(16) {
    white-space:normal !important;
    overflow:visible !important;
    text-overflow:clip !important;
    overflow-wrap:break-word !important;
    word-break:normal !important;
  }
  .print-table td:nth-child(2) { font-weight:600; }
  .print-table td:nth-child(16) { line-height:1.3; }
  .print-footer { margin-top:7px; padding-top:5px; border-top:1px solid #cbd5df;
    color:#64748b; font-size:7pt; display:flex; justify-content:space-between; }
  @media screen {
    body { padding:12px; }
    .print-head, #printTotals, .table-title, .print-table { max-width:100%; }
    .screen-note { margin:0 0 10px; padding:8px 10px; background:#eef7fb;
      color:#24516b; border:1px solid #b9dbe9; font-size:11px; }
  }
  @media print { .screen-note { display:none; } }
</style>
</head>
<body>
<div class="screen-note">Pratinjau cetak — pilih orientasi Landscape jika dialog printer tidak otomatis mengaturnya. Ukuran kertas: A4 Landscape.</div>
<header class="print-head">
  <div><h1>RINCIAN DATA PROCUREMENT</h1>
  <p>Direktorat Pendidikan · Total Data Procurement</p></div>
  <div class="print-meta">Dicetak: ${printedAt}<br>Jumlah data: ${totalRows}</div>
</header>
<section id="printTotals">${totals.innerHTML}</section>
<div class="table-title">DAFTAR DATA PROCUREMENT</div>
${table.outerHTML}
<footer class="print-footer"><span>Aplikasi Procurement Direktorat Pendidikan</span><span>${totalRows}</span></footer>
<script>
  window.addEventListener("load", function(){
    setTimeout(function(){ window.focus(); window.print(); }, 500);
  });
<\/script>

</body>
</html>`;

  printWindow.document.open();
  printWindow.document.write(doc);
  printWindow.document.close();
}



/** Cetak dashboard aktif (utama atau Yayasan) dari KPI sampai seluruh panel dan tabel.
 * Filter yang sedang dipilih dipertahankan sebagai keterangan; kontrol filter tidak dicetak.
 * Chart canvas dikonversi menjadi gambar agar grafik ikut tercetak.
 */
function printDashboardReport(sectionId){
  const source=document.getElementById(sectionId);
  if(!source){alert('Dashboard tidak ditemukan.');return;}
  const isYayasan=sectionId==='dashboardYayasan';
  const title=isYayasan?'DASHBOARD PROCUREMENT YAYASAN':'DASHBOARD UTAMA PROCUREMENT';
  const printWindow=window.open('','_blank');
  if(!printWindow){alert('Jendela cetak diblokir browser. Izinkan pop-up untuk aplikasi ini, lalu klik PRINT kembali.');return;}

  const clone=source.cloneNode(true);
  clone.removeAttribute('id');
  clone.querySelectorAll('.dash-filter,.dashboard-print-btn,.dash-reset,.latest-view-all,.trend-chart-filter,.report-no-print').forEach(el=>el.remove());
  clone.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
  clone.querySelectorAll('button').forEach(el=>el.remove());
  clone.querySelectorAll('select,input,textarea').forEach(el=>{
    const wrap=document.createElement('span');wrap.textContent=el.value||'';el.replaceWith(wrap);
  });

  // Preserve rendered chart content: canvas itself is not reliably cloned by browsers.
  const originalCanvases=source.querySelectorAll('canvas');
  const clonedCanvases=clone.querySelectorAll('canvas');
  originalCanvases.forEach((canvas,i)=>{
    const target=clonedCanvases[i];
    if(!target)return;
    try{
      const img=document.createElement('img');
      img.src=canvas.toDataURL('image/png',1);
      img.alt='Grafik dashboard';
      img.className='dashboard-print-chart-image';
      target.replaceWith(img);
    }catch(e){target.replaceWith(document.createTextNode('Grafik tidak dapat dimuat pada pratinjau cetak.'));}
  });

  // Remove sticky/scroll clipping so every visible table column is printed.
  clone.querySelectorAll('.latest-procurement-wrap,.latest-procurement-card,.dash-card,.dash-grid-4,.dash-grid-bottom,.dashboard-latest-trend-row').forEach(el=>{
    el.style.overflow='visible';el.style.maxHeight='none';
  });
  clone.querySelectorAll('.latest-procurement-table').forEach(table=>{
    table.style.width='100%';table.style.minWidth='0';table.style.tableLayout='auto';
  });

  const filterIds=[
    ['Level','filterLevel'],['Periode Thn','filterPeriodeThn'],['Bidang','filterBidang'],
    ['Bagian','filterBagian'],['Status Pekerjaan','filterStatusPekerjaan'],
    ['Status Pencairan','filterStatusPencairan'],['Ket','filterKeterangan']
  ];
  const filterText=filterIds.map(([label,id])=>{
    const values=getDashboardFilterValues(id);if(!values.length)return '';
    return label+': '+values.join(', ');
  }).filter(Boolean).join('  |  ')||'Semua data';
  const printedAt=new Date().toLocaleString('id-ID',{day:'2-digit',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});

  const doc=`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
  <style>
  @page{size:A4 landscape;margin:7mm}
  *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  html,body{margin:0;padding:0;background:#fff!important;color:#172033!important;font-family:Arial,Helvetica,sans-serif}
  body{font-size:8pt}
  .print-title{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin:0 0 8px;padding:0 0 7px;border-bottom:2px solid #17435f}
  .print-title h1{margin:0;color:#12324b;font-size:16pt;font-weight:800}.print-title p{margin:3px 0 0;color:#526477;font-size:8pt}
  .print-meta{text-align:right;color:#526477;font-size:7pt;line-height:1.5}
  .dashboard-print-content{display:block!important;width:100%!important;max-width:none!important;margin:0!important;padding:0!important;background:#fff!important;color:#172033!important}
  .dashboard-print-content *{color:#172033!important;text-shadow:none!important;box-shadow:none!important}
  .dashboard-print-content .dash-kpi-row{display:grid!important;grid-template-columns:repeat(5,minmax(0,1fr))!important;gap:5px!important;margin:0 0 7px!important}
  .dashboard-print-content .dash-kpi{min-width:0!important;padding:7px!important;border:1px solid #aebdca!important;border-radius:4px!important;background:#f3f7fa!important;min-height:0!important}
  .dashboard-print-content .dash-kpi span,.dashboard-print-content .dash-kpi strong{color:#172033!important}
  .dashboard-print-content .dash-kpi strong{font-size:10pt!important;white-space:normal!important;overflow-wrap:anywhere}
  .dashboard-print-content .kpi-icon,.dashboard-print-content .kpi-right{display:none!important}
  .dashboard-print-content .dash-grid-4{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:6px!important;margin:0 0 7px!important}
  .dashboard-print-content .dash-grid-bottom{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:6px!important;margin:0 0 7px!important}
  .dashboard-print-content .dashboard-latest-trend-row{display:block!important;margin:0!important}
  .dashboard-print-content .dash-card{min-width:0!important;overflow:visible!important;break-inside:avoid;page-break-inside:avoid;margin:0 0 7px!important;padding:7px!important;border:1px solid #c4ced7!important;border-radius:4px!important;background:#fff!important}
  .dashboard-print-content .dash-card-title,.dashboard-print-content .procurement-panel-head{color:#12324b!important;background:#eaf1f6!important;border-bottom:1px solid #c4ced7!important;padding:5px!important;font-size:8pt!important}
  .dashboard-print-content .dash-card-title span,.dashboard-print-content .procurement-panel-title strong{color:#12324b!important}
  .dashboard-print-content .dash-chart{height:auto!important;min-height:95px!important;max-height:165px!important}
  .dashboard-print-content canvas,.dashboard-print-chart-image{display:block!important;max-width:100%!important;width:100%!important;height:auto!important;max-height:145px!important;object-fit:contain!important}
  .dashboard-print-content .trend-full-chart{height:auto!important;min-height:100px!important;max-height:175px!important}
  .dashboard-print-content .latest-procurement-wrap{width:100%!important;max-width:none!important;overflow:visible!important}
  .dashboard-print-content .latest-procurement-table{width:100%!important;min-width:0!important;table-layout:auto!important;border-collapse:collapse!important;font-size:6.2pt!important;color:#172033!important}
  .dashboard-print-content .latest-procurement-table thead{display:table-header-group!important}
  .dashboard-print-content .latest-procurement-table th{position:static!important;padding:4px 3px!important;background:#dce8f1!important;color:#12324b!important;border:1px solid #9cabb8!important;font-size:6pt!important;white-space:normal!important;line-height:1.2!important}
  .dashboard-print-content .latest-procurement-table td{padding:4px 3px!important;background:#fff!important;color:#172033!important;border:1px solid #c4ced7!important;font-size:6pt!important;white-space:normal!important;overflow-wrap:anywhere!important;line-height:1.2!important}
  .dashboard-print-content .latest-procurement-table tr{break-inside:avoid;page-break-inside:avoid}
  .dashboard-print-content .latest-procurement-table .latest-plan{min-width:0!important;max-width:none!important;overflow:visible!important;text-overflow:clip!important}
  .dashboard-print-content .latest-status{display:inline!important;padding:0!important;border:0!important;background:transparent!important;color:#172033!important}
  .dashboard-print-content .bidang-summary-list,.dashboard-print-content .status-summary-grid,.dashboard-print-content .database-summary{color:#172033!important}
  .dashboard-print-content .status-summary-grid{gap:4px!important}
  .dashboard-print-content .status-summary-grid *,.dashboard-print-content .bidang-summary-list *,.dashboard-print-content .database-summary *{font-size:6.5pt!important}
  .print-filter-note{margin:0 0 8px;color:#526477;font-size:7pt}
  .print-footer{margin-top:7px;padding-top:4px;border-top:1px solid #c4ced7;color:#64748b;font-size:7pt;display:flex;justify-content:space-between}
  @media screen{body{padding:12px}.print-screen-note{margin:0 0 10px;padding:8px;background:#eef7fb;color:#24516b;font-size:11px}}
  @media print{.print-screen-note{display:none}}
  </style></head><body>
  <div class="print-screen-note">Pratinjau cetak — kertas A4 Landscape. Seluruh panel dashboard dan tabel akan dicetak.</div>
  <header class="print-title"><div><h1>${title}</h1><p>Ringkasan nilai, analisis, grafik, dan pengadaan terbaru</p></div><div class="print-meta">Dicetak: ${printedAt}<br>Orientasi: A4 Landscape</div></header>
  <div class="print-filter-note">Filter aktif: ${filterText.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</div>
  <main class="dashboard-print-content">${clone.innerHTML}</main>
  <footer class="print-footer"><span>Aplikasi Procurement Direktorat Pendidikan</span><span>${title}</span></footer>
  <script>window.addEventListener('load',function(){setTimeout(function(){window.focus();window.print();},650)});<\/script>
  
<style id="annual-print-pagination-final-fix">
/* Final print layout: ringkas, terbaca, dan tidak memotong kartu */
@page { size: A4 landscape; margin: 8mm; }
@media print {
  html, body {
    width:100% !important; min-width:0 !important; height:auto !important;
    margin:0 !important; padding:0 !important; overflow:visible !important;
    background:#fff !important; color:#111827 !important;
    -webkit-print-color-adjust:exact !important; print-color-adjust:exact !important;
  }
  body.annual-print-mode #laporanTahunan {
    position:absolute !important; inset:0 auto auto 0 !important;
    display:block !important; width:100% !important; max-width:none !important;
    min-height:0 !important; height:auto !important; overflow:visible !important;
    margin:0 !important; padding:0 !important; background:#fff !important;
  }
  body.annual-print-mode #laporanTahunan #annualPrintArea {
    display:block !important; position:relative !important; inset:auto !important;
    width:100% !important; max-width:none !important; min-height:0 !important;
    height:auto !important; overflow:visible !important; margin:0 !important;
    padding:0 !important; box-sizing:border-box !important;
    color:#111827 !important; background:#fff !important;
  }
  /* Judul laporan hanya muncul pada hasil cetak, bukan tampilan aplikasi */
  body.annual-print-mode #annualPrintArea::before {
    content:"PERBANDINGAN PENGADAAN TAHUNAN";
    display:block !important; width:100% !important; box-sizing:border-box !important;
    margin:0 0 4mm !important; padding:0 0 3mm !important;
    border-bottom:2px solid #0e7490 !important;
    color:#0f2742 !important; font-size:16pt !important;
    font-weight:900 !important; letter-spacing:.06em !important;
    text-align:center !important; line-height:1.2 !important;
    break-after:avoid !important; page-break-after:avoid !important;
  }
  body.annual-print-mode #laporanTahunan .annual-hero,
  body.annual-print-mode #laporanTahunan .annual-filter,
  body.annual-print-mode #laporanTahunan .annual-print-button { display:none !important; }

  /* KPI + judul dijaga utuh di halaman pertama */
  body.annual-print-mode #laporanTahunan .annual-kpis {
    display:grid !important; grid-template-columns:repeat(5,minmax(0,1fr)) !important;
    gap:3mm !important; margin:0 0 4mm !important; padding:0 !important;
    break-inside:avoid !important; page-break-inside:avoid !important;
  }
  body.annual-print-mode #laporanTahunan .annual-kpi {
    min-width:0 !important; padding:3mm !important; margin:0 !important;
    background:#fff !important; color:#111827 !important;
    border:1px solid #cbd5e1 !important; box-shadow:none !important;
    break-inside:avoid !important; page-break-inside:avoid !important;
  }
  body.annual-print-mode #laporanTahunan .annual-kpi-label {font-size:6.5pt !important;color:#475569 !important}
  body.annual-print-mode #laporanTahunan .annual-kpi-value {font-size:10pt !important;color:#0f172a !important;white-space:normal !important;overflow-wrap:anywhere !important}
  body.annual-print-mode #laporanTahunan .annual-kpi-note {font-size:5.5pt !important;color:#64748b !important}

  /* Empat grafik disusun dua kolom agar tidak melebar dan tidak menjadi banyak halaman */
  body.annual-print-mode #laporanTahunan .annual-grid {
    display:grid !important; grid-template-columns:repeat(2,minmax(0,1fr)) !important;
    grid-auto-flow:row !important; align-items:stretch !important;
    gap:3mm !important; width:100% !important; margin:0 !important;
    padding:0 !important; overflow:visible !important;
  }
  body.annual-print-mode #laporanTahunan .annual-grid > .annual-card {
    grid-column:auto !important; min-width:0 !important; width:auto !important;
    margin:0 !important; padding:3mm !important; box-sizing:border-box !important;
    background:#fff !important; color:#111827 !important;
    border:1px solid #cbd5e1 !important; box-shadow:none !important;
    break-inside:avoid !important; page-break-inside:avoid !important;
  }
  body.annual-print-mode #laporanTahunan .annual-card-title {font-size:8pt !important;color:#0f172a !important}
  body.annual-print-mode #laporanTahunan .annual-card-sub {font-size:5.5pt !important;color:#64748b !important}
  body.annual-print-mode #laporanTahunan .annual-chart-box,
  body.annual-print-mode #laporanTahunan .annual-chart-box.small {
    height:43mm !important; min-height:43mm !important; max-height:43mm !important;
    width:100% !important; overflow:hidden !important;
  }
  body.annual-print-mode #laporanTahunan canvas {
    display:block !important; width:100% !important; max-width:100% !important;
    max-height:40mm !important; break-inside:avoid !important;
  }

  /* Tabel dimulai di halaman berikutnya; baris tabel tidak terbelah */
  body.annual-print-mode #laporanTahunan .annual-table-print-section {
    grid-column:1 / -1 !important;
    break-before:page !important; page-break-before:always !important;
  }
  body.annual-print-mode #laporanTahunan .annual-table-wrap {overflow:visible !important;width:100% !important}
  body.annual-print-mode #laporanTahunan .annual-table,
  body.annual-print-mode #laporanTahunan table {
    width:100% !important; min-width:0 !important; border-collapse:collapse !important;
    table-layout:auto !important;
  }
  body.annual-print-mode #laporanTahunan thead {display:table-header-group !important}
  body.annual-print-mode #laporanTahunan tr {break-inside:avoid !important;page-break-inside:avoid !important}
  body.annual-print-mode #laporanTahunan th,
  body.annual-print-mode #laporanTahunan td {
    padding:2mm 1.5mm !important; font-size:6.2pt !important;
    color:#1f2937 !important; border:1px solid #cbd5e1 !important;
    white-space:normal !important; overflow-wrap:anywhere !important;
  }

  /* Analisa boleh pindah utuh ke halaman berikutnya bila ruang tidak cukup */
  body.annual-print-mode #laporanTahunan .annual-analysis-panel {
    grid-column:1 / -1 !important; margin-top:0 !important;
    break-inside:avoid !important; page-break-inside:avoid !important;
  }
  body.annual-print-mode #laporanTahunan .annual-analysis-grid {
    display:grid !important; grid-template-columns:repeat(4,minmax(0,1fr)) !important;
    gap:2mm !important;
  }
  body.annual-print-mode #laporanTahunan .annual-insight-grid {
    display:grid !important; grid-template-columns:repeat(2,minmax(0,1fr)) !important;
    gap:2mm !important;
  }
  body.annual-print-mode #laporanTahunan .annual-analysis-item,
  body.annual-print-mode #laporanTahunan .annual-insight-card,
  body.annual-print-mode #laporanTahunan .annual-analysis-conclusion {
    min-width:0 !important; padding:2.5mm !important;
    background:#f8fafc !important; color:#111827 !important;
    border:1px solid #cbd5e1 !important; box-shadow:none !important;
    break-inside:avoid !important; page-break-inside:avoid !important;
  }
  body.annual-print-mode #laporanTahunan .annual-analysis-label,
  body.annual-print-mode #laporanTahunan .annual-analysis-text,
  body.annual-print-mode #laporanTahunan .annual-analysis-section-title,
  body.annual-print-mode #laporanTahunan .annual-insight-card p {color:#334155 !important}
  body.annual-print-mode #laporanTahunan .annual-analysis-value {color:#0f172a !important}
}


/* ===== PREMIUM EXECUTIVE LOGIN / ARCHITECTURAL SKYLINE ===== */
#loginOverlay{background:radial-gradient(ellipse at 18% 42%,rgba(28,71,104,.42),transparent 42%),linear-gradient(118deg,#071321 0%,#0a1c2b 48%,#06111f 100%)!important;isolation:isolate;overflow:hidden}
#loginOverlay:before{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;background:linear-gradient(90deg,rgba(4,13,25,.22),transparent 50%,rgba(3,10,20,.28)),radial-gradient(ellipse at 50% 100%,rgba(34,211,238,.10),transparent 48%)}
#loginOverlay .login-city{position:absolute!important;inset:0!important;z-index:0!important;overflow:hidden;opacity:1!important;perspective:900px;background:linear-gradient(180deg,rgba(5,16,29,.04),rgba(5,15,27,.22) 55%,rgba(3,10,19,.88))}
#loginOverlay .login-building{bottom:0!important;opacity:.78!important;filter:drop-shadow(0 0 13px rgba(70,170,205,.12));background-color:rgba(17,43,62,.72)!important;border:1px solid rgba(123,190,211,.20)!important;box-shadow:inset 0 0 28px rgba(36,118,151,.12),0 0 24px rgba(8,27,43,.25)!important;animation:premiumTowerGlow 7s ease-in-out infinite alternate}
#loginOverlay .login-building:before{opacity:.72!important;background-image:repeating-linear-gradient(90deg,transparent 0 12px,rgba(116,210,226,.24) 13px 14px),repeating-linear-gradient(0deg,transparent 0 17px,rgba(116,210,226,.22) 18px 19px)!important}
#loginOverlay .login-building:nth-of-type(odd){animation-delay:-3s}
#loginOverlay .login-horizon{height:2px!important;background:linear-gradient(90deg,transparent,rgba(82,197,216,.65),rgba(218,184,116,.6),transparent)!important;box-shadow:0 0 28px rgba(64,190,211,.35)!important}
#loginOverlay .login-flying-line{background:linear-gradient(90deg,transparent,#d7b978,rgba(96,211,222,.8),transparent)!important;box-shadow:0 0 12px rgba(213,185,122,.48)!important;animation:premiumLightTrail 8s ease-in-out infinite}
#loginOverlay .login-hero{z-index:3!important;max-width:760px!important}
#loginOverlay .login-hero-line{height:2px!important;width:90px!important;background:linear-gradient(90deg,#b99a61,#e8d6a9,transparent)!important;box-shadow:0 0 18px rgba(207,177,116,.35)!important}
#loginOverlay .login-hero h1{font-family:Georgia,'Times New Roman',serif!important;font-weight:600!important;letter-spacing:-2.1px!important;text-shadow:0 8px 36px rgba(0,0,0,.48)!important}
#loginOverlay .login-hero h1 span{background:linear-gradient(100deg,#f4e6c4 0%,#c7a66a 48%,#f2dfb4 100%)!important;-webkit-background-clip:text!important;background-clip:text!important}
#loginOverlay .login-hero h1 strong,#loginOverlay .login-hero h1 em{color:#f4f6f8!important}
#loginOverlay .login-value{background:rgba(14,34,49,.64)!important;border:1px solid rgba(195,169,117,.22)!important;color:#e8e2d5!important;backdrop-filter:blur(12px);box-shadow:0 12px 30px rgba(0,0,0,.14)!important}
#loginOverlay .login-value i,#loginOverlay .login-value:nth-child(2) i,#loginOverlay .login-value:nth-child(3) i{background:linear-gradient(145deg,#b99a61,#80643a)!important;color:#101d29!important;box-shadow:0 0 15px rgba(190,158,98,.18)!important}
#loginOverlay .login-card{z-index:5!important;background:linear-gradient(150deg,rgba(255,255,255,.98),rgba(242,246,248,.97))!important;border:1px solid rgba(226,208,168,.8)!important;border-radius:25px!important;box-shadow:0 32px 90px rgba(0,0,0,.43),0 0 0 7px rgba(255,255,255,.035),inset 0 1px 0 #fff!important;color:#152536!important;backdrop-filter:blur(22px)!important}
#loginOverlay .login-card:before{background:linear-gradient(90deg,transparent,#b99a61,#e8d6a9,transparent)!important;height:2px!important}
#loginOverlay .login-brand h2{color:#12263a!important;font-size:26px!important;letter-spacing:-.7px!important}
#loginOverlay .login-brand p{color:#718092!important}
#loginOverlay .login-card-tagline{color:#9a7944!important;letter-spacing:.19em!important}
#loginOverlay .login-field label{color:#34495b!important}
#loginOverlay .login-input{background:#f7f9fb!important;color:#172b3e!important;border:1px solid #d9e1e7!important;box-shadow:inset 0 1px 2px rgba(18,39,58,.035)!important}
#loginOverlay .login-input::placeholder{color:#9aa7b3!important}
#loginOverlay .login-input:focus{border-color:#b99a61!important;box-shadow:0 0 0 3px rgba(185,154,97,.13)!important;background:#fff!important}
#loginOverlay .login-input-icon{color:#8796a3!important}
#loginOverlay .login-button{background:linear-gradient(110deg,#142b40,#1d4057 55%,#142b40)!important;border:1px solid rgba(207,177,116,.65)!important;color:#f8f4eb!important;box-shadow:0 12px 26px rgba(16,40,59,.22)!important;letter-spacing:.04em!important;transition:transform .25s,box-shadow .25s,filter .25s!important}
#loginOverlay .login-button:hover{transform:translateY(-2px)!important;box-shadow:0 16px 32px rgba(16,40,59,.3),0 0 18px rgba(185,154,97,.16)!important;filter:brightness(1.08)}
#loginOverlay .login-logo{position:relative;width:76px!important;height:76px!important;border-radius:23px!important;background:linear-gradient(145deg,#17364c,#0b1b2a)!important;color:#e8d5a8!important;font-size:29px!important;border:1px solid rgba(213,185,122,.78)!important;box-shadow:0 12px 30px rgba(13,36,54,.24),inset 0 1px 0 rgba(255,255,255,.22)!important;animation:premiumLogoFloat 4s ease-in-out infinite}
#loginOverlay .login-logo:before{content:"";position:absolute;inset:-7px;border-radius:27px;border:1px solid rgba(207,177,116,.62);border-top-color:transparent;border-bottom-color:transparent;animation:premiumLogoOrbit 5s linear infinite}
#loginOverlay .login-logo:after{content:"";position:absolute;inset:-13px;border-radius:31px;border:1px dashed rgba(105,203,215,.42);animation:premiumLogoOrbit 12s linear infinite reverse}
#loginOverlay .login-logo i{position:relative;z-index:2;text-shadow:0 0 16px rgba(232,213,168,.35);animation:premiumLogoPulse 2.8s ease-in-out infinite}
#loginOverlay .login-logo-wrap{margin-bottom:19px!important}
@keyframes premiumLogoOrbit{to{transform:rotate(360deg)}}
@keyframes premiumLogoFloat{0%,100%{transform:translateY(0);box-shadow:0 12px 30px rgba(13,36,54,.24),0 0 0 rgba(207,177,116,0)}50%{transform:translateY(-5px);box-shadow:0 18px 36px rgba(13,36,54,.30),0 0 22px rgba(207,177,116,.18)}}
@keyframes premiumLogoPulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.35)}}
@keyframes premiumTowerGlow{0%{opacity:.55;filter:drop-shadow(0 0 5px rgba(70,170,205,.08))}100%{opacity:.9;filter:drop-shadow(0 0 18px rgba(70,170,205,.18))}}
@keyframes premiumLightTrail{0%,100%{opacity:.18;transform:translateX(-12px)}50%{opacity:.8;transform:translateX(16px)}}
@media(prefers-reduced-motion:reduce){#loginOverlay .login-logo,#loginOverlay .login-logo:before,#loginOverlay .login-logo:after,#loginOverlay .login-logo i,#loginOverlay .login-building,#loginOverlay .login-flying-line{animation:none!important}}
@media(max-width:900px){#loginOverlay .login-hero h1{font-size:clamp(38px,8vw,62px)!important}#loginOverlay .login-card{margin-inline:auto!important}}

</style>

</body></html>`;
  printWindow.document.open();printWindow.document.write(doc);printWindow.document.close();
}
