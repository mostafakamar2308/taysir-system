const MIXPANEL_TOKEN = process.env.NEXT_PUBLIC_MIXPANEL_TOKEN;

let mixpanelInitialized = false;
let mixpanelScheduled = false;
let mixpanelLoading: Promise<void> | null = null;
let warnedMissingToken = false;

async function loadAndInitMixpanel() {
  if (mixpanelInitialized || mixpanelLoading) return;

  mixpanelLoading = (async () => {
    try {
      const { default: mixpanel } = await import("mixpanel-browser");
      mixpanel.init(MIXPANEL_TOKEN!, {
        debug: false,
        track_pageview: true,
        persistence: "localStorage",
        record_sessions_percent: 100,
        record_heatmap_data: true,
        autocapture: true,
        api_host: "https://api-eu.mixpanel.com",
      });
      mixpanelInitialized = true;
    } catch (error) {
      console.error("Mixpanel failed to initialize:", error);
    } finally {
      mixpanelLoading = null;
    }
  })();

  await mixpanelLoading;
}

export const initMixpanel = () => {
  if (typeof window === "undefined" || mixpanelInitialized || mixpanelScheduled) {
    return;
  }

  if (!MIXPANEL_TOKEN) {
    if (!warnedMissingToken) {
      warnedMissingToken = true;
      console.warn("Mixpanel token is missing! Check your .env file.");
    }
    return;
  }

  mixpanelScheduled = true;
  const run = () => {
    mixpanelScheduled = false;
    void loadAndInitMixpanel();
  };

  const idleWindow = window as Window & {
    requestIdleCallback?: (
      callback: () => void,
      options?: { timeout: number },
    ) => number;
  };

  if (idleWindow.requestIdleCallback) {
    idleWindow.requestIdleCallback(run, { timeout: 2000 });
  } else {
    window.setTimeout(run, 1);
  }
};
