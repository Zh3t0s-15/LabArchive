(function () {
  const runtime = window.LABARCHIVE_SUPABASE_CONFIG || {};
  const hasClientFactory = Boolean(window.supabase && typeof window.supabase.createClient === 'function');
  const isConfigured = Boolean(runtime.url && runtime.anonKey && hasClientFactory);

  window.labArchiveSupabase = {
    configured: isConfigured,
    config: {
      url: runtime.url || '',
      anonKey: runtime.anonKey || '',
      storageBucket: runtime.storageBucket || 'lab-files'
    },
    client: isConfigured
      ? window.supabase.createClient(runtime.url, runtime.anonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        })
      : null
  };
})();
