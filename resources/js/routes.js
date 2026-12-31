import PageNotLoaded from "./pages/PageNotLoaded";

// The import resolves empty when it failed and a reload is coming (reloadForNewBuild): stand in for the page until then.
const page = load => () => load().then(module => module ?? PageNotLoaded);

const Story = page(() => import("./pages/Story"));
const Scenarios = page(() => import("./pages/Scenarios"));
const Achievements = page(() => import("./pages/Achievements"));
const Map = page(() => import("./pages/Map"));
const Info = page(() => import("./pages/Info"));
const Campaigns = page(() => import("./pages/Campaigns"));
const Login = page(() => import("./pages/Login"));
const Party = page(() => import("./pages/Party"));
const Characters = page(() => import("./pages/Characters"));
const Items = page(() => import("./pages/Items"));
const Buildings = page(() => import("./pages/Buildings"));
const Shared = page(() => import("./pages/Shared"));
const Settings = page(() => import("./pages/Settings"));
const Summaries = page(() => import("./pages/Summaries"));

export default [
    {path: '/', redirect: '/story'},
    {path: '/story/:id?', component: Story},
    {path: '/scenarios', component: Scenarios},
    {path: '/summaries', component: Summaries},
    {path: '/diary', component: Summaries},
    {path: '/map', component: Map},
    {path: '/achievements', component: Achievements},
    {path: '/info', name: 'info', component: Info, props: route => ({contribute: !!route.query.contribute})},
    {path: '/campaigns', component: Campaigns},
    {path: '/party', component: Party},
    {path: '/characters', component: Characters},
    {path: '/items', component: Items},
    {path: '/buildings', component: Buildings},
    {path: '/login/:id/:token', component: Login},
    {path: '/settings', component: Settings},
    {path: '/shared/:version/:id/:storage/:path?/:game?', component: Shared},
    {path: '/:pathMatch(.*)*', redirect: '/story'},
];
