/**
 * The token in a one-time link, read from after the `#` so it never reaches
 * server logs, then removed from the address bar.
 */
export function useLinkToken() {
  const token = ref(window.location.hash.slice(1));
  onMounted(() => {
    if (token.value) window.history.replaceState(window.history.state, "", window.location.pathname);
  });
  return token;
}
