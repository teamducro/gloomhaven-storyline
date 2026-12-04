<template>
    <article class="diary-line flex gap-3 py-2 border-b border-gray-600" data-test="diary-line">
        <button type="button" class="text-sm text-white2-50 whitespace-nowrap text-left w-24 shrink-0"
                :class="{'cursor-default': appData.read_only, 'hover:text-white': !appData.read_only}"
                :disabled="appData.read_only" :title="appData.read_only ? null : $t('diary.edit-note')" @click="edit">
            {{ formatTime(entry.date) }}
        </button>

        <div class="flex-1 min-w-0">
            <p v-if="entry.text" class="whitespace-pre-line" data-test="diary-text">{{ entry.text }}</p>
            <template v-else-if="entry.baseline">
                <collapse>
                    <template #trigger>
                        <span class="font-bold">{{ $t('diary.baseline-text') }} ({{ changes.length }})</span>
                    </template>
                    <ul class="mt-1 text-sm">
                        <li v-for="(change, index) in changes" :key="index">{{ describe(change) }}</li>
                    </ul>
                </collapse>
            </template>
            <template v-else>
                <p v-if="changes.length" class="font-bold">{{ describe(changes[0]) }}</p>
                <ul v-if="changes.length > 1" class="text-sm text-white2-75">
                    <li v-for="(change, index) in changes.slice(1)" :key="index">{{ describe(change) }}</li>
                </ul>
            </template>
            <p v-if="entry.note && !editing" class="italic mt-1 whitespace-pre-line" data-test="diary-note">{{ entry.note }}</p>

            <form v-if="editing" class="mt-2" data-test="diary-edit" @submit.prevent="save">
                <label class="block text-sm mb-1">
                    {{ $t('diary.date') }}
                    <input v-model="date" type="datetime-local" class="p-1 rounded bg-black2-25 ml-2">
                </label>
                <textarea v-model="text" rows="2" class="w-full p-2 rounded bg-black2-25"
                          :placeholder="$t('diary.note')"></textarea>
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
import dayjs from "dayjs";
import Card from "../../../models/Card";
import ItemRepository from "../../../repositories/ItemRepository";
import Confirm from "../../../mixins/Confirm";

export default {
    inject: ['appData'],
    mixins: [Confirm],
    props: {
        entry: Object,
        changes: Array,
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
            this.date = this.initialDate = dayjs(this.entry.date).format('YYYY-MM-DDTHH:mm');
            this.text = this.entry.text ?? this.entry.note ?? '';
            this.editing = true;
        },
        save() {
            // The field holds minutes only: keep the exact time unless the date was changed.
            if (this.date !== this.initialDate) {
                this.entry.date = dayjs(this.date).valueOf() || this.entry.date;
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
        remove() {
            this.confirm(this.$t('diary.delete'), this.entry.text || this.describe(this.changes[0] || this.entry.changes[0] || {}), () => {
                this.editing = false;
                app.diary.remove(this.entry);
            });
        },
        // Sub-type of a change with its from/to: e.g. a scenario 'unlocked', 'completed' or 'uncompleted'.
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

            return this.$t('diary.changes.' + key, {...values, ...who, ...subject});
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
