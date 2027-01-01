// A link the shop had before (T263): `old.webserbisyo.com/menu?table=4` → `new.webserbisyo.com/menu?table=4`.

/**
 * The few lines that send a browser to the shop's link now, run while the page is still arriving. An app
 * installed from the old link stays where it is: leaving its own address would show a browser bar inside it,
 * and lose what the phone keeps there. Slugs are only small letters, numbers and dashes, so they are safe here.
 */
export function movedScript(from: string, to: string): string {
  return `(function(f,t){var l=location;if(navigator.standalone||matchMedia('(display-mode: standalone)').matches)return;var h=l.host,p=l.pathname,s='/'+f;if(h.indexOf(f+'.')===0)h=t+h.slice(f.length);if(p===s||p.indexOf(s+'/')===0)p='/'+t+p.slice(s.length);l.replace(l.protocol+'//'+h+p+l.search+l.hash)})(${JSON.stringify(from)},${JSON.stringify(to)})`;
}
