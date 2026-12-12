<template>
    <div class="flex">
        <a v-if="copy" v-clipboard:copy="url" class="cursor-pointer mr-2 copied">
            <img :src="`${baseUrl}/img/icons/copy-link${black ? '-black' : ''}.png`" alt="copy-link"
                 :srcset="`${baseUrl}/img/icons/copy-link${black ? '-black' : ''}@2x.png 2x`"
                 class="opacity-75 hover:opacity-100 transition-opacity duration-200"/>
        </a>
        <a
                v-for="network in networks"
                :key="network"
                :href="shareUrl(network)"
                :target="network === 'messages' ? null : '_blank'"
                rel="noopener"
                class="cursor-pointer"
                :class="{
                    'ml-auto': network === 'reddit' && marginCenter,
                    'mr-2': networks.length-1 !== networks.indexOf(network)
                }">
            <img :src="`${baseUrl}/img/icons/${network}${black ? '-black' : ''}.png`" :alt="network"
                 :srcset="`${baseUrl}/img/icons/${network}${black ? '-black' : ''}@2x.png 2x`"
                 class="opacity-75 hover:opacity-100 transition-opacity duration-200"/>
        </a>
    </div>
</template>

<script>
    import tippy from "tippy.js";
    import BaseUrl from "../../mixins/BaseUrl";

    export default {
        mixins: [BaseUrl],
        props: {
            url: {
                type: String
            },
            title: {
                type: String,
                default: 'Gloomhaven Storyline Tracker'
            },
            description: {
                type: String,
                default: 'The spoiler free storyline tracker for Gloomhaven'
            },
            hashtags: {
                type: String,
                default: 'Gloomhaven'
            },
            black: {
                type: Boolean,
                default: false
            },
            copy: {
                type: Boolean,
                default: true
            },
            marginCenter: {
                type: Boolean,
                default: false
            },
            networks: {
                type: Array,
                default: () => {
                    return [
                        'whatsapp',
                        'email',
                        'reddit',
                        'facebook',
                        'twitter'
                    ]
                }
            }
        },
        data() {
            return {
                copyTippy: null
            }
        },
        mounted() {
            if (this.copy) {
                this.addCopyTippy();
            }
        },
        methods: {
            shareUrl(network) {
                const url = encodeURIComponent(this.url);
                const title = encodeURIComponent(this.title);
                const description = encodeURIComponent(this.description);
                const hashtags = encodeURIComponent(this.hashtags);

                return {
                    whatsapp: `https://api.whatsapp.com/send?text=${title}%0D%0A${url}%0D%0A%0D%0A${description}`,
                    email: `mailto:?subject=${title}&body=${url}%0D%0A%0D%0A${description}`,
                    messages: `sms:?&body=${description}%0A${url}`,
                    reddit: `https://www.reddit.com/submit?url=${url}&title=${title}`,
                    facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}&hashtag=${hashtags}`,
                    twitter: `https://twitter.com/intent/tweet?text=${title}&url=${url}&hashtags=${hashtags}`,
                }[network];
            },
            addCopyTippy() {
                if (this.copyTippy) {
                    return;
                }

                this.copyTippy = tippy('.copied', {
                    trigger: 'click',
                    content: this.$t('Copied'),
                    onShown(tippy) {
                        setTimeout(() => {
                            tippy.hide();
                        }, 1500);
                    }
                });
            }
        }
    }
</script>

<style scoped>

</style>
