// The only file you need to edit to go live. README.md says where each value comes from.
window.DAILY = {
  SUPABASE_URL: 'https://evpxbcolpqcuterbtvnb.supabase.co',        // https://xxxx.supabase.co
  SUPABASE_ANON_KEY: 'sb_publishable_7YVrFWwujegAWLXn46-JVQ_zwOOVSQW',   // the public "anon" key, never the service_role key
  EMAIL_CODES: true,       // true once your own email sender is connected and both email templates contain {{ .Token }}
  PHONE_SIGNIN: false,     // true once a text message provider is connected in Supabase
  ADSENSE_CLIENT: '',      // ca-pub-0000000000000000
  ADSENSE_SLOT: '',        // the ad unit's number
  SITE_URL: 'https://brainbagel.app',            // the site's public address, such as https://example.com. Used in invite links sent from the app
  OPERATOR: '',            // legal name shown in the privacy policy and terms
  CONTACT_EMAIL: ''        // for privacy requests and takedowns
};
