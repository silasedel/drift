// [env4] environment pass 4: ?env4off switches every [env4] change off (the before / after A/B of the pass)
export const ENV4_OFF = typeof location !== 'undefined' && /[?&]env4off\b/.test(location.search);
