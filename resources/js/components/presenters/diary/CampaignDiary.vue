<template>
    <div id="diary">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 mb-4" data-test="diary-filters">
            <span class="material-icons" :title="$t('diary.filter')">filter_list</span>
            <label v-for="category in categoryNames" :key="category" class="flex items-center cursor-pointer text-sm">
                <input type="checkbox" class="mr-1" :data-test="'diary-filter-' + category"
                       :checked="!hidden.includes(category)" @change="toggle(category)">
                {{ $t('diary.categories.' + category) }}
            </label>
        </div>

        <form v-if="!appData.read_only" class="mb-6" data-test="diary-add-note" @submit.prevent="addNote">
            <textarea v-model="note" rows="2" class="w-full p-2 rounded bg-black2-25"
                      :placeholder="$t('diary.add-note')"></textarea>
            <div v-if="note" class="flex flex-wrap items-center gap-2 mt-2">
                <input v-model="noteDate" type="datetime-local" class="p-1 rounded bg-black2-25" :aria-label="$t('diary.date')">
                <button type="submit" class="mdc-button mdc-button--raised">
                    <span class="mdc-button__ripple"></span>
                    <i class="material-icons mdc-button__icon" aria-hidden="true">add</i>
                    <span class="mdc-button__label">{{ $t('diary.add-note') }}</span>
                </button>
            </div>
        </form>

        <p v-if="!chapters.length">{{ $t('diary.empty') }}</p>

        <section v-for="chapter in shownChapters" :key="chapter.key" class="chapter mb-8">
            <h2 class="font-title text-lg mb-2 border-b border-white2-25">
                {{ chapter.title }}
                <span v-if="chapter.date" class="text-sm text-white2-50 ml-2">{{ formatDay(chapter.date) }}</span>
            </h2>
            <diary-line v-for="entry in chapter.entries" :key="entry.id" :entry="entry"
                        :changes="visibleChanges(entry)"/>
        </section>

        <button v-if="chapters.length > limit" type="button" class="mdc-button" data-test="diary-earlier"
                @click="limit += pageSize">
            <span class="mdc-button__ripple"></span>
            <span class="mdc-button__label">{{ $t('diary.earlier') }}</span>
        </button>
    </div>
</template>

<script>
import dayjs from "dayjs";
import {categoryNames, isCompletion} from "../../../services/DiaryChanges";

const pageSize = 5;

export default {
    inject: ['appData'],
    data() {
        return {
            entries: [],
            hidden: app.diary.hiddenCategories(),
            categoryNames,
            note: '',
            noteDate: '',
            now: '',
            limit: pageSize,
            pageSize,
        }
    },
    computed: {
        // Every completed scenario starts a chapter: the scenario, then the town and road until the next one.
        chapters() {
            const chapters = [];
            let current = {key: 'before', title: this.$t('diary.before'), entries: []};
            this.entries.filter(entry => !entry.baseline || entry.changes.length).forEach(entry => {
                const completed = entry.baseline ? [] : entry.changes.filter(isCompletion);
                if (entry.baseline || completed.length) {
                    chapters.push(current);
                    current = {
                        key: entry.id,
                        title: entry.baseline ? this.$t('diary.baseline')
                            : this.$t('diary.chapter', {scenario: completed.map(change => this.scenarioName(change.s)).join(', ')}),
                        date: entry.date,
                        entries: [],
                    };
                }
                if (this.isVisible(entry)) {
                    current.entries.push(entry);
                }
            });
            chapters.push(current);

            // Newest first, so the last play session is on top.
            return chapters.filter(chapter => chapter.entries.length || chapter.date).reverse();
        },
        shownChapters() {
            return this.chapters.slice(0, this.limit);
        },
    },
    mounted() {
        this.refresh();
        this.$listen('diary-updated', this.refresh);
        this.$listen('campaigns-changed', this.refresh);
    },
    methods: {
        refresh() {
            app.diary.flush();
            this.entries = app.diary.entries(this.appData.game);
            this.now = this.noteDate = dayjs().format('YYYY-MM-DDTHH:mm');
        },
        visibleChanges(entry) {
            return entry.changes.filter(change => !this.hidden.includes(app.diary.category(change)));
        },
        isVisible(entry) {
            if (entry.text) {
                return !this.hidden.includes('notes');
            }

            return entry.baseline || !!entry.note || this.visibleChanges(entry).length > 0;
        },
        toggle(category) {
            this.hidden = this.hidden.includes(category)
                ? this.hidden.filter(hidden => hidden !== category)
                : [...this.hidden, category];
            app.diary.setHiddenCategories(this.hidden);
        },
        addNote() {
            // The field holds minutes only: an untouched date means now, so the note follows what just happened.
            const date = this.noteDate === this.now ? Date.now() : dayjs(this.noteDate).valueOf() || Date.now();
            app.diary.addNote(this.appData.game, date, this.note.trim());
            this.note = '';
        },
        scenarioName(id) {
            const scenario = app.scenarios?.first(scenario => String(scenario.id) === String(id));

            return scenario ? `#${id} ${this.$t(scenario.name)}` : `#${id}`;
        },
        formatDay(date) {
            return new Date(date).toLocaleDateString();
        },
    }
}
</script>
