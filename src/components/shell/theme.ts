/** Theme persistence key + the no-flash inline script for <head>. Light is the default. */
export const THEME_STORAGE_KEY = 'fe-trail-theme'

export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='dark'){document.documentElement.setAttribute('data-theme','dark')}}catch(e){}})();`
