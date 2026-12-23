<template>
    <component v-if="component" v-bind:is="component"></component>
</template>
<script>
import {shallowReactive} from "vue";

// Storylines stay eager: Story.vue zooms the svg right after it renders. The rest (~2.5 MB, mostly character icons) loads on first use.
const svgs = shallowReactive(import.meta.glob('../../../svg/storylines/*.svg', {query: '?raw', import: 'default', eager: true}));
const lazySvgs = import.meta.glob(['../../../svg/**/*.svg', '!../../../svg/storylines/*.svg'], {query: '?raw', import: 'default'});

export default {
    props: {
        src: String,
        classes: [Array, String],
        width: Number,
        id: String,
    },

    watch: {
        path: {
            immediate: true,
            async handler(path) {
                if (!svgs[path] && lazySvgs[path]) {
                    // Undefined when a failed chunk load was suppressed (offline or reloading); retry on the next mount.
                    const svg = await lazySvgs[path]();
                    if (svg) {
                        svgs[path] = svg;
                    }
                }
            }
        }
    },

    computed: {
        path() {
            return '../../../svg/' + (this.src.endsWith('.svg') ? this.src : this.src + '.svg');
        },
        // Separate from component: classes is often an inline array, a new one each parent render, but the markup stays equal.
        markup() {
            if (!svgs[this.path]) {
                return null;
            }

            const container = document.createElement('div');
            container.innerHTML = svgs[this.path];
            const svg = container.querySelector('svg');

            const classes = [this.classes].flat().join(' ').split(/\s+/).filter(Boolean);
            svg.classList.add(...classes);
            if (this.width) {
                svg.setAttribute('width', this.width);
            }
            if (this.id) {
                svg.setAttribute('id', this.id);
            }
            svg.querySelectorAll('defs, script, style').forEach(el => el.remove());

            return container.outerHTML;
        },
        // A new component object per render made Vue remount the whole svg on every parent update.
        component() {
            return this.markup && {template: this.markup};
        },
    }
};
</script>
