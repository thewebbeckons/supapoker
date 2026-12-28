/**
 * The work item detail panel is mounted once in the workspace layout and driven
 * by `?item=42`, so any page can open an item and every open item is a link.
 */
export function useWorkItemPanel() {
  const route = useRoute();
  const router = useRouter();

  const openNumber = computed(() => {
    const value = Number(route.query.item);
    return Number.isInteger(value) && value > 0 ? value : null;
  });

  function open(number: number) {
    return router.push({ query: { ...route.query, item: number } });
  }

  function close() {
    const { item: _item, ...query } = route.query;
    return router.push({ query });
  }

  /** Bumped after the panel saves, so lists underneath can refresh. */
  const revision = useState("work-item-panel-revision", () => 0);
  function notifyChanged() {
    revision.value += 1;
  }

  return { openNumber, open, close, revision: readonly(revision), notifyChanged };
}
