// Veřejné údaje projektu Supabase „osobni-aplikace“.
// Publishable klíč smí být v prohlížeči, data chrání pravidla RLS v databázi.
export const SUPABASE_URL = 'https://nvjyxwsyrcslaruvqkkm.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_dL451QgRqYCR-BFwGTHOzg_1IXdrP9I';

// Druhy akcí: barva plakátu a barva písma na něm.
export const DRUHY = {
  sesleni: { nazev: 'Sešlost', barva: '#F2C230', inkoust: '#000000' },
  oslava: { nazev: 'Oslava', barva: '#FF6B95', inkoust: '#000000' },
  bowling: { nazev: 'Bowling', barva: '#3550F0', inkoust: '#FFFFFF' },
  vylet: { nazev: 'Výlet', barva: '#3DAE74', inkoust: '#000000' },
  vecere: { nazev: 'Večeře', barva: '#6E2752', inkoust: '#FFFFFF' },
  jine: { nazev: 'Něco jiného', barva: '#C6CCD4', inkoust: '#000000' },
};
