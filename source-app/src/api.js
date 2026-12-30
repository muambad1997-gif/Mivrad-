// Couche API MIVRAD — le serveur est le backend Fastify public.
export const API_BASE = (process.env.EXPO_PUBLIC_API_URL || 'https://36399a04bc558ddd002399f93c0c33b22500f9cf2e1c2ec5421bb511b28ba2e.fly.dev:3000') + '/api';

let token = '';
export const setToken = (t) => { token = t || ''; };
export const getToken = () => token;

export async function api(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion internet.');
  }
  let data = {};
  try { data = response.status === 204 ? {} : await response.json(); } catch (_) { /* corps vide */ }
  if (!response.ok) throw new Error(data.error || `Erreur serveur (${response.status})`);
  return data;
}

export const C = {
  navy: '#0E2A47',
  navyDark: '#091C31',
  gold: '#D4A944',
  goldSoft: '#F3E3BC',
  cream: '#F8F6F0',
  white: '#FFFFFF',
  ink: '#1B2A3A',
  muted: '#6B7A88',
  line: '#E6E4DC',
  green: '#1F8A5F',
  red: '#C25450',
  orange: '#D97F35',
};

export const money = (n, currency = 'FC') =>
  `${Number(n || 0).toLocaleString('fr-FR')} ${currency}`;

export const todayISO = () => new Date().toISOString().slice(0, 10);

export const dateFR = (iso) => {
  if (!iso) return '';
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};

// +243 par défaut ; l'utilisateur peut changer l'indicatif.
export const COUNTRY_CODES = [
  { code: '+243', label: 'RD Congo +243' },
  { code: '+242', label: 'Congo Brazzaville +242' },
  { code: '+241', label: 'Gabon +241' },
  { code: '+237', label: 'Cameroun +237' },
  { code: '+250', label: 'Rwanda +250' },
  { code: '+257', label: 'Burundi +257' },
  { code: '+1', label: 'USA/Canada +1' },
  { code: '+33', label: 'France +33' },
  { code: '+32', label: 'Belgique +32' },
];

export const REACTIONS = [
  { key: 'aimer', label: 'Aimer', icon: '❤️' },
  { key: 'lu', label: "J'ai lu", icon: '✅' },
  { key: 'serai_la', label: 'Je serai là', icon: '🙋' },
  { key: 'pas_la', label: 'Je ne serai pas là', icon: '🙅' },
  { key: 'empeche', label: 'Empêché', icon: '⚠️' },
  { key: 'malade', label: 'Malade', icon: '🤒' },
];
export const REACTION_LABELS = Object.fromEntries(REACTIONS.map((r) => [r.key, `${r.icon} ${r.label}`]));
