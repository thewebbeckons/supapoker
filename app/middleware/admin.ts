/** Use after `registered-auth`. */
export default defineNuxtRouteMiddleware(() => {
  if (!useCurrentUser().isAdmin.value) return navigateTo("/");
});
