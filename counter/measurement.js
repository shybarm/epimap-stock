(() => {
  // Count one public finder entry, not stock polling or user selections.
  const clinic = "https://ihaveallergy.com";
  if (window.top === window.self || document.referrer !== clinic + "/" ||
      location.origin !== "https://shybarm.github.io" ||
      location.pathname !== "/epimap-stock/counter/measurement.html" ||
      location.search || location.hash) return;
  if (window.__epimapMeasured) return;
  window.__epimapMeasured = true;
  const id = "G-671NNHCM9J";
  const page = "https://ihaveallergy.com/epimap/index.html";
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag("consent", "default", {
    analytics_storage: "denied", ad_storage: "denied",
    ad_user_data: "denied", ad_personalization: "denied",
  });
  window.gtag("set", "ads_data_redaction", true);
  window.gtag("js", new Date());
  const config = {
    send_page_view: false, allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: page, page_referrer: "", page_title: "EpiMap",
  };
  window.gtag("config", id, config);
  window.gtag("event", "page_view", {
    send_to: id, page_location: page, page_path: "/epimap/index.html",
    page_referrer: "", page_title: "EpiMap",
  });
  const tag = document.createElement("script");
  tag.async = true;
  tag.referrerPolicy = "no-referrer";
  tag.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
  document.head.appendChild(tag);
})();
