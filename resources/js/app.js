import './services/app/globals';
import components from './services/app/components';
import ScenarioRepository from "./repositories/ScenarioRepository";
import ScenarioValidator from "./validators/ScenarioValidator";
import ShareState from "./services/ShareState";
import QuestRepository from "./repositories/QuestRepository";
import AchievementRepository from "./repositories/AchievementRepository";
import {createRouter, createWebHashHistory} from 'vue-router';
import i18nEn from "./lang/en/en";
import Helpers from './services/Helpers';
import store from "store/dist/store.modern";
import UserRepository from "./apiRepositories/UserRepository";
import StoryRepository from "./apiRepositories/StoryRepository";
import EchoService from "./services/app/EchoService";
import StorySyncer, {flushSync} from "./services/StorySyncer";
import OfflineChecker from "./services/app/OfflineChecker";
import ItemRepository from "./repositories/ItemRepository";
import BuildingRepository from "./repositories/BuildingRepository";
import OverlayRepository from "./repositories/OverlayRepository";
import * as Sentry from "@sentry/vue";
import migrateVersion1Progress from "./services/app/migrateVersion1Progress";
import migrateVersion2Progress from "./services/app/migrateVersion2Progress";
import migrateDonationProsperity from "./services/app/migrateDonationProsperity";
import migrateSheets from "./services/app/migrateSheets";
import isWebpSupported from "./services/app/isWebpSupported";
import listenToCrtlS from "./services/app/listenToCrtlS";
import checkHasMouse from "./services/app/checkHasMouse";
import checkOrientation from "./services/app/checkOrientation";
import TreasureValidator from "./validators/TreasureValidator";
import Diary from "./services/Diary";
import {createApp, markRaw} from 'vue';
import setInitialLanguage from "./services/app/setInitialLanguage";
import {gsap} from "gsap";
import {Flip} from "gsap/Flip.js";
import getEnabledGames from "./services/app/getEnabledGames";
import getFont from "./services/app/getFont";
import BaseUrl from "./mixins/BaseUrl";
import {Game} from "./models/Game";
import GameData from "./services/GameData";
import SheetRepository from "./repositories/SheetRepository";
import enableGame from "./services/app/enableGame";
import registerServiceWorker from "./services/app/RegisterServiceWorker";
import redactUrl from "./services/app/redactUrl";
import reloadForNewBuild from "./services/app/reloadForNewBuild";
import routes from './routes';
import bus from './services/EventBus';
import createLegacyI18n from './services/createLegacyI18n';
import registerGlobals from './services/app/registerGlobals';
import '../sass/theme.scss';
import '../sass/app.scss';

gsap.registerPlugin(Flip);

const router = createRouter({history: createWebHashHistory(), routes});

window.addEventListener('vite:preloadError', (event) => reloadForNewBuild() && event.preventDefault());
// Chrome, Firefox and Safari messages for a lazy route chunk that failed to load.
router.onError((error) => {
    if (/dynamically imported module|Importing a module script failed/.test(error?.message)) {
        reloadForNewBuild();
    }
    console.error(error);
});

// Router 4 ignores URL changes until its first navigation is done, then overwrites them; follow those made while booting.
let bootHash = location.hash;
const removeBootGuard = router.beforeResolve(() => {
    if (location.hash !== bootHash) {
        bootHash = location.hash;
        return location.hash.slice(1) || '/';
    }
    removeBootGuard();
});

const i18n = createLegacyI18n({en: i18nEn});
window.i18n = i18n.global;

const vueApp = createApp({
    mixins: [BaseUrl],
    provide() {
        const root = this;

        // Getters, so injected components read the live value
        return {
            appData: {
                get game() {
                    return root.game;
                },
                get mainGame() {
                    return root.mainGame;
                },
                get story() {
                    return root.story;
                },
                get hasMouse() {
                    return root.hasMouse;
                },
                // This shorthand is needed to use it in vue templates
                get read_only() {
                    return root.story?.read_only;
                },
            },
        };
    },
    data() {
        return {
            game: null,
            mainGame: import.meta.env.MIX_MAIN_GAME || Game.gh,
            story: null,
            enabledGames: {},
            scenarios: null,
            quests: null,
            achievements: null,
            items: null,
            buildings: null,
            overlays: null,
            webpSupported: true,
            hasMouse: false,
            isPortrait: true,
            user: null,
            stories: collect(),
            campaignId: 'local',
            campaignData: {},
            font: null,

            // Stateless for the UI: raw, so their reads aren't proxied and tracked
            scenarioRepository: markRaw(new ScenarioRepository),
            questRepository: markRaw(new QuestRepository),
            achievementRepository: markRaw(new AchievementRepository),
            itemRepository: markRaw(new ItemRepository),
            buildingRepository: markRaw(new BuildingRepository),
            overlayRepository: markRaw(new OverlayRepository),
            userRepository: markRaw(new UserRepository),
            storyRepository: markRaw(new StoryRepository),
            echo: markRaw(new EchoService),
            scenarioValidator: markRaw(new ScenarioValidator),
            treasureValidator: markRaw(new TreasureValidator),
            storySyncer: markRaw(new StorySyncer),
            diary: markRaw(new Diary),
            offlineChecker: markRaw(new OfflineChecker(this.$bus))
        }
    },
    async mounted() {
        this.beforeBoot();
        // Before any boot work, so a failed boot can still switch game or campaign.
        this.$bus.$on('game-selected', this.switchGame);
        this.$bus.$on('campaign-selected', this.switchCampaign);
        this.$bus.$on('load-campaign-data', this.loadCampaignData);

        try {
            await this.loadCampaignData(true);
            await this.$nextTick();
        } catch (error) {
            this.reportBootError(error);
        }
        await this.campaignsChanged();

        await (new ShareState).loadOldLink();

        document.getElementById('bg').style['background-image'] = `url('${this.baseUrl}/img/background-highres.jpg'), url('${this.baseUrl}/img/background-lowres.jpg')`;

        setInitialLanguage();

        this.$bus.$emit('open-donations');

        listenToCrtlS();
    },
    methods: {
        async campaignsChanged(shouldSync = true) {
            // Defaults and validations written while loading aren't the player's doing
            await this.diary.quietly(async () => {
                const results = await Promise.allSettled([
                    this.fetchAchievements(),
                    this.fetchScenarios(shouldSync),
                    this.fetchItems(),
                    this.fetchBuildings(),
                    this.fetchOverlays(),
                ]);
                results.filter(result => result.status === 'rejected')
                    .forEach(result => this.reportBootError(result.reason));

                this.story = this.stories.firstWhere('campaignId', this.campaignId);
            });
            this.diary.ensureBaseline(this.game);
            this.$bus.$emit('campaigns-changed');
        },
        async fetchAchievements() {
            this.achievements = this.achievementRepository.fetch(this.game);
            await this.$nextTick();
            this.$bus.$emit('achievements-updated');

            return true;
        },
        async fetchScenarios(shouldSync = true) {
            this.quests = this.questRepository.fetch(this.game);
            this.scenarios = this.scenarioRepository.fetch(this.game);
            this.scenarioRepository.setQuests(this.scenarios, this.quests);

            await this.$nextTick();
            try {
                this.scenarioValidator.validate(shouldSync);
                this.treasureValidator.validate();
            } finally {
                this.$bus.$emit('scenarios-updated');
            }

            return true;
        },
        async fetchItems() {
            let items = {}
            this.enabledGames.forEach((game) => {
                // FC uses GH items
                if (game !== Game.fc) {
                    items = {...items, ...this.itemRepository.fetch(game).items};
                }
            })
            this.items = collect(items);
            await this.$nextTick();

            return true;
        },
        async fetchBuildings() {
            this.buildings = this.buildingRepository.fetch(this.game);
            await this.$nextTick();
            this.$bus.$emit('buildings-updated');

            return true;
        },
        async fetchOverlays() {
            this.overlays = this.overlayRepository.fetch(this.game);
            await this.$nextTick();
            this.$bus.$emit('overlays-updated');

            return true;
        },
        switchLocal(campaignId = 'local') {
            this.campaignId = campaignId;
            store.set('campaignId', this.campaignId);
            this.story = null
        },
        storedGame() {
            const game = store.get('game');
            // A game from another branch/release may not exist in this build
            if (game && !new GameData().validate(game)) {
                store.set('game', this.mainGame);
                return this.mainGame;
            }

            return game || this.mainGame;
        },
        async switchGame(game) {
            // loadCampaignData sets this.game, comparing it with the previous game
            store.set('game', game);
            await this.switchCampaign(this.campaignId);
        },
        async switchCampaign(campaignId, shouldFetch = false) {
            // Store what's pending under the campaign it happened in, before the id changes.
            this.diary.flush();
            await flushSync();
            this.campaignId = campaignId;
            store.set('campaignId', this.campaignId);
            await this.loadCampaignData(shouldFetch);
            await this.campaignsChanged();
        },
        loadCampaignData(shouldFetch = false) {
            return this.diary.quietly(() => this.readCampaignData(shouldFetch));
        },
        async readCampaignData(shouldFetch) {
            this.campaignId = store.get('campaignId') || 'local';

            if (shouldFetch) {
                await this.fetchCampaignData();
            }

            // Before the first load the game is only the device setting, not yet a campaign's edition
            const previousGame = Object.keys(this.campaignData).length ? this.game : null;
            const stored = store.get(this.campaignId) || {};
            const loaded = JSON.stringify(stored);
            this.campaignData = migrateVersion2Progress(stored);
            this.campaignData = migrateDonationProsperity(this.campaignId, this.campaignData);
            migrateSheets(this.campaignData);
            // Crossover defaults depend on the campaign (MP classes in use)
            this.enabledGames = getEnabledGames();
            this.game = this.storedGame();
            const gloomhavenGame = (new SheetRepository).gloomhavenGame();
            if ([Game.gh, Game.gh2].includes(this.game)) {
                this.game = gloomhavenGame;
            }
            // The edition is per campaign: a settings change, campaign switch, restore or sync can swap gh and gh2
            if (previousGame && previousGame !== this.game && [previousGame, this.game].every(game => [Game.gh, Game.gh2].includes(game))) {
                this.$bus.$emit('toast', this.$t('games-enabled.edition-switched', {game: this.$t(this.game)}));
            }
            if (!this.enabledGames.includes(this.game)) {
                this.enabledGames = enableGame(this.game);
            }
            if ([Game.gh2, Game.fc].includes(this.game) && !this.enabledGames.includes(Game.gh)) {
                this.enabledGames = enableGame(Game.gh);
            }
            // gh2 is played in the gh slot, so it's enabled along with gh
            if (this.enabledGames.includes(Game.gh) && !this.enabledGames.includes(gloomhavenGame)) {
                this.enabledGames = enableGame(gloomhavenGame);
            }
            this.stories = this.storyRepository.getStories();
            if (JSON.stringify(this.campaignData) !== loaded) {
                this.storySyncer.absorbMigrations();
            }
            if (Helpers.loggedIn()) {
                this.user = this.userRepository.getUser();
            }

            this.stories.each(story => {
                this.echo.listen(story, async newStory => {
                    if (!this.storyRepository.replaceStory(newStory)) {
                        return;
                    }
                    await this.loadCampaignData();
                    await this.campaignsChanged(false);
                });
            });
        },
        async fetchCampaignData() {
            try {
                let promises = [
                    this.storyRepository.sharedStories()
                ];

                if (Helpers.loggedIn()) {
                    promises.push(this.userRepository.find());
                    promises.push(this.storyRepository.stories());
                }

                await Promise.all(promises);
            } catch (e) {
                // offline
            }
        },
        reportBootError(error) {
            this.$bus.errorHandler(error);
            this.$bus.$emit('toast', this.$t('boot-error'), false);
        },
        beforeBoot() {
            this.enabledGames = getEnabledGames();
            this.$bus.$on('enabled-games-changed', (enabledGames) => this.enabledGames = enabledGames);
            this.$bus.$on('orientation-changed', (isPortrait) => this.isPortrait = isPortrait);
            this.$bus.$on('has-mouse', (hasMouse) => this.hasMouse = hasMouse);
            checkOrientation(this.$bus);
            this.offlineChecker.handle();
            this.webpSupported = isWebpSupported();
            checkHasMouse(this.$bus);
            migrateVersion1Progress();
            this.game = this.storedGame();
            getFont();
            registerServiceWorker();
        }
    }
});

// Vue components
Object.entries(components)
    .forEach(([path, component]) => vueApp.component(path.split('/').pop().split('.')[0], component.default));

// Before Sentry, which wraps the errorHandler set here.
registerGlobals(vueApp);

if (Helpers.inProduction() && import.meta.env.MIX_SENTRY_DSN) {
    Sentry.init({
        app: vueApp,
        dsn: import.meta.env.MIX_SENTRY_DSN,
        release: 'gloomhaven-storyline@' + __APP_VERSION__,
        logErrors: false,
        // Component props (JoinSharedCampaign, ShareIcons) carry the token.
        attachProps: false,
        // Scripts that in-app browsers and extensions inject. Filter by source, never by message: that hides our own errors too.
        denyUrls: [/^iabjs:\/\//, /^(chrome|moz|safari|safari-web)-extension:\/\//],
        beforeBreadcrumb: breadcrumb => {
            if (typeof breadcrumb.message === 'string') {
                breadcrumb.message = redactUrl(breadcrumb.message);
            }
            for (const key of ['from', 'to', 'url']) {
                if (typeof breadcrumb.data?.[key] === 'string') {
                    breadcrumb.data[key] = redactUrl(breadcrumb.data[key]);
                }
            }
            // The raw console arguments: the message has the same text, redacted.
            delete breadcrumb.data?.arguments;
            return breadcrumb;
        },
        // Offline requests are expected (offline-first, sync retries); online, a Network Error means the API is unreachable.
        beforeSend: (event, hint) => {
            if (navigator.onLine === false && hint.originalException?.message === 'Network Error') {
                return null;
            }
            if (event.request?.url) {
                event.request.url = redactUrl(event.request.url);
            }
            if (event.request?.headers?.Referer) {
                event.request.headers.Referer = redactUrl(event.request.headers.Referer);
            }
            // An error without a stack gets the page URL as the file name of its only frame.
            event.exception?.values?.flatMap(value => value.stacktrace?.frames || [])
                .filter(frame => frame.filename)
                .forEach(frame => frame.filename = redactUrl(frame.filename));
            return event;
        },
    });
}

bus.errorHandler = error => vueApp.config.errorHandler(error, null, 'event bus');
vueApp.config.globalProperties.$bus = bus;
vueApp.use(router);
vueApp.use(i18n);
window.app = vueApp.mount('#app');
