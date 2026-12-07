<template>
    <article class="diary-line flex gap-3 py-2 border-b border-gray-600" data-test="diary-line">
        <!-- The baseline has no moment of its own: it opens from its edit button -->
        <span v-if="entry.baseline" class="w-24 shrink-0"></span>
        <button v-else type="button" class="text-sm text-white2-50 whitespace-nowrap text-left w-24 shrink-0"
                :class="{'cursor-default': appData.read_only, 'hover:text-white': !appData.read_only}"
                :disabled="appData.read_only" :title="appData.read_only ? null : $t(entry.note || entry.text ? 'diary.edit-note' : 'diary.add-note')" @click="edit">
            {{ formatTime(entry.date) }}
        </button>

        <div class="flex-1 min-w-0">
            <template v-if="!editing">
                <p v-if="entry.text" class="whitespace-pre-line" data-test="diary-text">{{ entry.text }}</p>
                <collapse v-else-if="entry.baseline">
                    <template #trigger>
                        <span class="font-bold">{{ $t('diary.baseline-text') }} ({{ changes.length }})</span>
                    </template>
                    <ul class="mt-1 text-sm">
                        <li v-for="(change, index) in changes" :key="index"><change-text v-bind="describe(change)"/></li>
                    </ul>
                    <button v-if="!appData.read_only" type="button" class="mdc-button mt-1" data-test="diary-baseline-edit" @click="edit">
                        <span class="mdc-button__ripple"></span>
                        <span class="mdc-button__label">{{ $t('diary.edit') }}</span>
                    </button>
                </collapse>
                <template v-else>
                    <p v-if="changes.length" class="font-bold"><change-text v-bind="describe(changes[0])"/></p>
                    <ul v-if="changes.length > 1" class="text-sm text-white2-75">
                        <li v-for="(change, index) in changes.slice(1)" :key="index"><change-text v-bind="describe(change)"/></li>
                    </ul>
                </template>
                <p v-if="entry.note && showNote" class="italic mt-1 whitespace-pre-line" data-test="diary-note">{{ entry.note }}</p>
            </template>

            <form v-else data-test="diary-edit" @submit.prevent="save">
                <label v-if="!entry.baseline" class="block text-sm mb-1">
                    {{ $t('diary.date') }}
                    <input v-model="date" type="date" required class="p-1 rounded bg-black2-25 ml-2 cursor-pointer" @click="showPicker">
                </label>
                <!-- Plain text while editing: a click here edits, it doesn't open the scenario or item -->
                <ul v-if="entry.changes.length" class="text-sm mb-2" data-test="diary-edit-lines">
                    <li v-for="(change, index) in entry.changes" :key="index" class="flex flex-wrap items-center gap-x-4 gap-y-1 py-1 border-b border-gray-700">
                        <span class="flex-1 min-w-40"><change-text :text="describe(change).text" :links="[]"/></span>
                        <label v-if="entry.baseline && isCompletion(change)" class="flex items-center gap-2" data-test="diary-split">
                            {{ $t('diary.split') }}
                            <input type="date" class="p-1 rounded bg-black2-25 cursor-pointer" @click="showPicker"
                                   @change="split(change, $event.target.value)">
                        </label>
                        <div v-else-if="targetsFor(change).length" class="relative border-b border-white2-25 w-56 max-w-full" data-test="diary-move">
                            <select class="block w-full h-full bg-transparent absolute inset-0 opacity-0 cursor-pointer"
                                    :aria-label="$t('diary.move')" @change="move(change, $event.target.value)">
                                <option value="" selected disabled>{{ $t('diary.move') }}</option>
                                <option v-for="target in targetsFor(change)" :key="target.entry.id" :value="target.entry.id">{{ target.title }}</option>
                            </select>
                            <span class="flex items-center text-white2-75">
                                {{ $t('diary.move') }}
                                <span class="ml-auto material-icons">keyboard_arrow_down</span>
                            </span>
                        </div>
                    </li>
                </ul>
                <textarea v-model="text" rows="2" class="w-full p-2 rounded bg-black2-25"
                          :placeholder="$t(entry.text ? 'diary.note' : 'diary.add-note')"></textarea>
                <div class="flex flex-wrap gap-2 mt-1">
                    <button type="submit" class="mdc-button mdc-button--raised">
                        <span class="mdc-button__ripple"></span>
                        <span class="mdc-button__label">{{ $t('diary.save') }}</span>
                    </button>
                    <button type="button" class="mdc-button" @click="editing = false">
                        <span class="mdc-button__ripple"></span>
                        <span class="mdc-button__label">{{ $t('diary.cancel') }}</span>
                    </button>
                    <button type="button" class="mdc-button ml-auto" data-test="diary-delete" @click="remove">
                        <span class="mdc-button__ripple"></span>
                        <i class="material-icons mdc-button__icon" aria-hidden="true">delete</i>
                        <span class="mdc-button__label">{{ $t('diary.delete') }}</span>
                    </button>
                </div>
            </form>
        </div>
    </article>
</template>

<script>
import {h} from "vue";
import dayjs from "dayjs";
import Card from "../../../models/Card";
import ItemRepository from "../../../repositories/ItemRepository";
import ScenarioNumber from "../../elements/ScenarioNumber.vue";
import CharacterIcon from "../../elements/CharacterIcon.vue";
import Confirm from "../../../mixins/Confirm";
import {isCompletion} from "../../../services/DiaryChanges";

// A described change with its names as links or scenario circles, and "level 1 → 2" with an icon arrow centered on the text instead of the font's arrow.
const ChangeText = {
    props: {text: String, links: Array},
    render() {
        const arrowed = text => text.split(/\s*→\s*/).flatMap((part, index) => index
            ? [h('span', {class: 'material-icons text-[1em]! align-middle rotate-90 mx-1', role: 'img', 'aria-label': '→'}, 'arrow_upward'), part]
            : [part]);
        if (!this.links.length) {
            return arrowed(this.text);
        }
        // Longest first, so a name inside another name doesn't take its link.
        const names = this.links.map(link => link.text).sort((a, b) => b.length - a.length);

        return this.text.split(new RegExp(`(${names.map(_.escapeRegExp).join('|')})`)).flatMap(part => {
            const link = this.links.find(link => link.text === part);

            if (!link) {
                return arrowed(part);
            }
            if (link.node) {
                return [link.node()];
            }
            const anchor = link.open ? h('a', {class: 'link', href: '#', onClick: e => {
                e.preventDefault();
                link.open();
            }}, part) : part;

            return link.icon ? [link.icon(), anchor] : [anchor];
        });
    },
};

export default {
    inject: ['appData'],
    components: {ChangeText},
    mixins: [Confirm],
    props: {
        entry: Object,
        changes: Array,
        showNote: {type: Boolean, default: true},
        targets: {type: Array, default: () => []},
    },
    data() {
        return {
            editing: false,
            date: '',
            initialDate: '',
            text: '',
        }
    },
    methods: {
        edit() {
            this.date = this.initialDate = dayjs(this.entry.date).format('YYYY-MM-DD');
            this.text = this.entry.text ?? this.entry.note ?? '';
            this.editing = true;
        },
        save() {
            // The field holds the day only: keep the time of day.
            if (this.date !== this.initialDate) {
                const time = dayjs(this.entry.date);
                this.entry.date = dayjs(this.date).hour(time.hour()).minute(time.minute()).valueOf() || this.entry.date;
            }
            // A custom note is its text; any other entry gets a note beside its changes.
            if (this.entry.text) {
                this.entry.text = this.text.trim() || this.entry.text;
            } else {
                this.entry.note = this.text.trim() || undefined;
            }
            this.editing = false;
            app.diary.update(this.entry);
        },
        isCompletion,
        // Open the calendar on a click anywhere in the field, not only on its icon.
        showPicker(event) {
            try {
                event.target.showPicker();
            } catch {
                // Not supported, or not from a real click: the field still takes typing.
            }
        },
        // Scenario lines stay with their scenario; an achievement only goes to a scenario that awards it, or anywhere when none does.
        targetsFor(change) {
            if (app.diary.category(change) === 'scenarios') {
                return [];
            }
            const sources = change.t === 'achievement' ? app.diary.achievementSources(change.s) : [];
            if (sources.length === 1) {
                return [];
            }

            const targets = this.targets.filter(target => target.entry.id !== this.entry.id
                && (!sources.length || target.entry.baseline || target.entry.changes.some(other => isCompletion(other) && sources.includes(String(other.s)))));

            // Back to the baseline alone isn't worth a select: only offer it beside a chapter.
            return targets.some(target => !target.entry.baseline) ? targets : [];
        },
        split(change, day) {
            // Typing a year fires a change for 0002, 0020, 0202 before 2026.
            if (!day || dayjs(day).year() < 2000) {
                return;
            }
            this.editing = false;
            app.diary.split(this.entry, change.s, dayjs(day).hour(12).valueOf());
        },
        move(change, id) {
            const target = this.targets.find(target => target.entry.id === id);
            if (target) {
                this.editing = false;
                app.diary.move(this.entry, change, target.entry);
            }
        },
        remove() {
            this.confirm(this.$t('diary.delete'), this.entry.text || this.describe(this.changes[0] || this.entry.changes[0] || {}).text, () => {
                this.editing = false;
                app.diary.remove(this.entry);
            });
        },
        // Its text and the names in it that open their scenario, item, card...; the key is the sub-type of a change with its
        // from/to: e.g. a scenario 'unlocked', 'completed' or 'uncompleted'.
        describe(change) {
            const className = change.c ? this.$t(`characters.${change.c}.name`) : '';
            const who = {name: change.n || className, class: className};
            const values = {from: change.f, to: change.v};
            const [scenarioId, treasure] = String(change.s).split('|');
            const key = ({
                scenario: () => change.v === 'complete' ? 'scenario-completed' : change.f === 'complete' ? 'scenario-uncompleted'
                    : change.v === 'hidden' ? 'scenario-hidden' : 'scenario-unlocked',
                treasure: () => change.v ? 'treasure' : 'treasure-removed',
                achievement: () => change.v ? 'achievement' : 'achievement-removed',
                'achievement-lost': () => change.v ? 'achievement-lost' : 'achievement-restored',
                'sheet-unlock': () => change.v ? 'sheet-unlock' : 'sheet-unlock-removed',
                design: () => change.v ? 'design' : 'design-removed',
                'class-unlock': () => change.v ? 'class-unlock' : 'class-unlock-removed',
                recipe: () => change.v ? 'recipe' : 'recipe-removed',
                sacrificed: () => change.v > change.f ? 'sacrificed' : 'restored',
                character: () => change.v ? 'character' : 'character-removed',
                item: () => change.v > change.f ? 'bought' : 'sold',
                event: () => change.v ? 'event-choice' : 'event',
                overlay: () => change.v ? 'overlay' : 'overlay-removed',
            }[change.t] || (() => change.t))();

            // Only look up what this change is about: a subject is a scenario, item, card... depending on the type.
            const subject = ({
                scenarios: () => ({scenario: this.scenarioName(scenarioId), treasure, choice: change.t === 'choice' ? this.scenarioName(change.v) : change.v}),
                achievements: () => ({achievement: this.modelName(app.achievements, change.s)}),
                party: () => ({index: Number(change.s) + 1}),
                characters: () => ({level: change.l, quest: this.questName(change.v), class: who.class || this.$t(`characters.${change.s}.name`)}),
                items: () => ({item: this.itemName(change.i ?? change.s)}),
                events: () => ({event: this.eventName(change.s), choice: change.v}),
                buildings: () => ({
                    building: this.modelName(app.buildings, change.s),
                    state: this.$t(String(change.v)),
                    overlay: this.modelName(app.overlays, change.s),
                }),
            }[app.diary.category(change)] || (() => ({})))();

            const text = this.$t('diary.changes.' + key, {...values, ...who, ...subject});

            return {
                // A character named after its class: "Brute", not "Brute (Brute)".
                text: who.name && who.name === who.class ? text.replace(`${who.name} (${who.class})`, who.name) : text,
                links: this.links(change, subject, who.name),
            };
        },
        // Only what still exists can be opened.
        links(change, subject, name) {
            const [id] = String(change.s).split('|');
            const open = (event, payload) => () => this.$bus.$emit(event, payload);
            const links = [];
            // A link opens, an icon goes before the name, a node replaces it.
            const add = (text, exists, open, extra = {}) => text && exists && links.push({text, open, ...extra});
            // The scenario's circle, coloured by its state, with its name; it opens the scenario itself.
            const scenario = (text, scenarioId) => {
                const model = this.find(app.scenarios, scenarioId);
                add(text, model, null, {node: () => h(ScenarioNumber, {scenario: model, showName: true, class: 'diary-scenario align-middle ml-1'})});
            };
            const icon = classId => () => h(CharacterIcon, {character: classId, class: 'inline-block w-5 h-5 align-text-bottom mr-1'});

            scenario(subject.scenario, id);
            if (change.t === 'choice') {
                scenario(subject.choice, change.v);
            }
            add(subject.achievement, this.find(app.achievements, change.s), open('open-achievement', {id: change.s}));
            add(subject.item, new ItemRepository().find(change.i ?? change.s), open('open-item', {id: change.i ?? change.s}));
            add(subject.event, subject.event !== change.s, open('open-event-card', {id: change.s, game: this.appData.game}));
            if (['building', 'building-state'].includes(change.t)) {
                add(subject.building, this.find(app.buildings, change.s), open('open-building-card', {id: change.s}));
            }
            if (change.c && name) {
                add(name, true, app.campaignData['character-' + id] ? () => this.openCharacter(id) : null, {icon: icon(change.c)});
            }
            if (change.t === 'class-unlock') {
                add(subject.class, true, null, {icon: icon(change.s)});
            }

            return links;
        },
        // Like a character icon: to the character sheet, on this character.
        async openCharacter(uuid) {
            if (!this.$route.path.includes('/characters')) {
                await this.$router.push('/characters');
            }
            this.$bus.$emit('select-character', uuid);
        },
        // Model names are translation keys.
        modelName(models, id) {
            const model = this.find(models, id);

            return model ? this.$t(model.name) : id;
        },
        find(models, id) {
            return models?.first(model => String(model.id) === String(id));
        },
        scenarioName(id) {
            const scenario = this.find(app.scenarios, id);

            return scenario ? `#${id} ${this.$t(scenario.name)}` : (id ? `#${id}` : '');
        },
        itemName(id) {
            const item = new ItemRepository().find(id);

            return item ? this.$t(item.name) : id;
        },
        questName(id) {
            const key = `personal_quests.${this.appData.game}-${id}.name`;

            return this.$te(key) ? this.$t(key) : id;
        },
        eventName(id) {
            if (!/^[^-]+-./.test(id)) {
                return id;
            }
            const card = new Card(id, this.appData.game);

            return `${this.$t(card.translatedType)} #${card.id}`;
        },
        formatTime(date) {
            return new Date(date).toLocaleString(undefined, {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
        },
    }
}
</script>

<style lang="scss">
@reference "../../../../sass/tailwind.css";

// Scenario circles sized to the text.
.diary-line .diary-scenario {
    button.is-small {
        @apply size-4.5 text-[0.55rem] leading-4;
    }

    > span {
        @apply ml-1;
    }
}
</style>
