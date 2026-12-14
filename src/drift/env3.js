// [env3] environment pass 3: ?env3off switches every [env3] change off (the before / after A/B of the pass)
export const ENV3_OFF = typeof location !== 'undefined' && /[?&]env3off\b/.test(location.search);
