<template>
    <div id="diary">
        <!-- On the line of the Story and Diary tabs (the card is the positioned parent); on phones beside the tab select -->
        <div class="absolute top-2 right-2 z-5">
            <dropdown ref="filter-dropdown" align="right">
                <template v-slot:trigger>
                    <button type="button" data-test="diary-filter"
                            class="mdc-icon-button material-icons p-2"
                            :class="{'text-primary': hidden.length}">
                        filter_list
                    </button>
                </template>

                <ul class="mdc-deprecated-list overflow-y-auto min-w-80" style="max-height: calc(100vh - 100px)"
                    aria-orientation="vertical" tabindex="-1">
                    <li class="mdc-deprecated-list-item cursor-pointer" @click="showAll">
                        <span class="mdc-deprecated-list-item__ripple"></span>
                        <span class="mdc-deprecated-list-item__text">{{ $t('Clear filter') }}</span>
                    </li>

                    <li role="separator" class="mdc-deprecated-list-divider my-2!"></li>

                    <li v-for="category in categoryNames" :key="category" :data-test="'diary-filter-' + category"
                        class="mdc-deprecated-list-item cursor-pointer"
                        :class="{'mdc-deprecated-list-item--activated': !hidden.includes(category)}"
                        @click="toggle(category)">
                        <span class="mdc-deprecated-list-item__ripple"></span>
                        <span class="mdc-deprecated-list-item__text">{{ $t('diary.categories.' + category) }}</span>
                    </li>
                </ul>
            </dropdown>
        </div>

        <p v-if="!chapters.length">{{ $t('diary.empty') }}</p>

        <section v-for="chapter in shownChapters" :key="chapter.key" class="chapter mb-8">
            <h2 class="font-title text-lg mb-2 border-b border-white2-25">
                {{ chapter.title }}
                <span v-if="chapter.date && !chapter.entry?.baseline" class="text-sm text-white2-50 ml-2">{{ formatDay(chapter.date) }}</span>
            </h2>
            <diary-line v-for="entry in chapter.entries" :key="entry.id" :entry="entry"
                        :changes="visibleChanges(entry)" :show-note="!hidden.includes('notes')" :targets="targets"/>
        </section>

        <button v-if="chapters.length > limit" type="button" class="mdc-button" data-test="diary-earlier"
                @click="limit += pageSize">
            <span class="mdc-button__ripple"></span>
            <span class="mdc-button__label">{{ $t('diary.earlier') }}</span>
        </button>
    </div>
</template>

<script>
import {categoryNames, isCompletion} from "../../../services/DiaryChanges";

const pageSize = 5;

export default {
    inject: ['appData'],
    data() {
        return {
            entries: [],
            hidden: app.diary.hiddenCategories(),
            categoryNames,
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
                        entry,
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

            // Newest first, so the last play session is on top; the baseline above all, it holds what's left to sort.
            return _.sortBy(chapters.filter(chapter => chapter.entries.length || chapter.date).reverse(), chapter => !chapter.entry?.baseline);
        },
        // Where a line can move: the entry that starts each chapter, oldest first.
        targets() {
            return this.chapters.filter(chapter => chapter.entry).reverse()
                .map(chapter => ({entry: chapter.entry, title: chapter.entry.baseline ? chapter.title : `${chapter.title} (${this.formatDay(chapter.date)})`}));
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
        },
        visibleChanges(entry) {
            return entry.changes.filter(change => !this.hidden.includes(app.diary.category(change)));
        },
        isVisible(entry) {
            const notes = !this.hidden.includes('notes');
            if (entry.text) {
                return notes;
            }

            return entry.baseline || (notes && !!entry.note) || this.visibleChanges(entry).length > 0;
        },
        toggle(category) {
            this.hidden = this.hidden.includes(category)
                ? this.hidden.filter(hidden => hidden !== category)
                : [...this.hidden, category];
            app.diary.setHiddenCategories(this.hidden);
        },
        showAll() {
            this.hidden = [];
            app.diary.setHiddenCategories(this.hidden);
            this.$refs['filter-dropdown'].close();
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
