# Application icons

Font Awesome Free 5.6.3 by Fonticons, Inc. (<https://fontawesome.com>).
The official solid icons and regular clipboard icon are reproduced without
modification from the pinned `@fortawesome/free-solid-svg-icons@5.6.3` and
`@fortawesome/free-regular-svg-icons@5.6.3` development dependencies.

Icons are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Upstream package code is MIT licensed; see [the upstream license notice](FontAwesome-LICENSE.txt).
No Font Awesome fonts are distributed or loaded by the application.

From `meteor/`, run `node scripts/generate-icons.cjs` to regenerate
`imports/ui/iconDefinitions.js` (`--check` verifies without writing). Commit these definitions so
production installs do not need icon generation or development dependencies.

A4F owns toolbar and instance-navigation icons. The standalone visualizer owns
its trace/projection icons independently. Both render official inline SVGs with
`currentColor`, without a CDN, icon font or shared global Font Awesome stylesheet.
