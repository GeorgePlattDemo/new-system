// Owner-initiated browser handoff. Neither a Store inquiry nor an order.
const home = 'https://user-1-production-9485a3c4.up.railway.app';
export function attachToHome(snapshot, status) {
  if (!snapshot?.revision?.definitionRevisionId) {
    status('Prepare a project definition first. You can save it without a Store answer.');
    return;
  }
  const build = JSON.parse(JSON.stringify({
    schema: 'stb-home-build-v1', ...snapshot, capturedAt: new Date().toISOString(),
    physicalRelease: false
  }));
  if (new Blob([JSON.stringify(build)]).size > 1000000) {
    status('This version exceeds the local attachment limit. Nothing was sent.');
    return;
  }
  const target = window.open(home + '/index.html#attach-build', '_blank');
  if (!target) {
    status('Allow the home record tab to open, then try again. Nothing was saved.');
    return;
  }
  const receive = event => {
    if (event.origin !== home || event.source !== target || event.data?.type !== 'STB_HOME_BUILD_READY') return;
    target.postMessage({type:'STB_HOME_BUILD', build}, home);
    stop();
    status('Review and save the proposed version in your home record tab. No purchase was made.');
  };
  const stop = () => {
    window.removeEventListener('message', receive);
    clearTimeout(timer);
  };
  window.addEventListener('message', receive);
  const timer = setTimeout(() => {
    stop();
    status('Home record handoff timed out. Try again. Your project is unchanged.');
  }, 30000);
  status('Opening your home record for review…');
}
