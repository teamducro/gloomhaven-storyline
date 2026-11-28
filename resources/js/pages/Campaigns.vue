<template>
    <div class="pt-12 pb-4 px-2 sm:px-4">

        <div v-if="paymentSuccess"
             class="w-full max-w-lg bg-white px-6 py-8 mt-8 mx-auto rounded-lg shadow-lg overflow-hidden lg:max-w-3xl lg:p-10">
            <h3 class="text-2xl text-gray-900 sm:text-3xl sm:leading-9">
                Payment Successful!
            </h3>
            <p class="mt-6 text-base text-gray-900">
                Thanks for your contribution, please check your email to enable your shared campaign!
            </p>
            <meme class="m-auto mt-4 max-w-full"/>

            <p class="mt-6 mb-2 text-base text-gray-900">
                Please spread the word and share this tracker with the community!
            </p>
            <share-icons :url="url" :black="true"/>
        </div>

        <template v-if="!loggedIn && !paymentSuccess && !initCode">
            <div class="mt-8 max-w-lg mx-auto rounded-lg shadow-lg overflow-hidden lg:max-w-3xl lg:flex">
                <div class="bg-white px-6 py-8 lg:shrink lg:p-10 lg:flex-1">
                    <h3 class="text-2xl text-gray-900 sm:text-3xl sm:leading-9">
                        1 year license
                    </h3>
                    <p class="mt-6 text-base text-gray-900">
                        Synchronised progress with all party members, all changes made are instantly available for
                        users with access to the shared campaign. By purchasing this license you support this
                        project! *
                    </p>
                    <div class="mt-8">
                        <div class="flex items-center">
                            <h4 class="shrink-0 pr-4 bg-white text-sm leading-5 tracking-wider font-semibold uppercase text-indigo-600">
                                What's included
                            </h4>
                            <div class="flex-1 border-t-2 border-gray-100"></div>
                        </div>
                        <ul class="mt-8 lg:grid lg:grid-cols-2 lg:gap-x-5 lg:gap-y-5">
                            <li class="flex items-start lg:col-span-1">
                                <div class="shrink-0">
                                    <inline-svg src="icons/check"/>
                                </div>
                                <p class="ml-3 text-sm leading-5 text-gray-600">
                                    Synchronised progress
                                </p>
                            </li>
                            <li class="mt-5 flex items-start lg:col-span-1 lg:mt-0">
                                <div class="shrink-0">
                                    <inline-svg src="icons/check"/>
                                </div>
                                <p class="ml-3 text-sm leading-5 text-gray-600">
                                    Automatic snapshots
                                </p>
                            </li>
                            <li class="mt-5 flex items-start lg:col-span-1 lg:mt-0">
                                <div class="shrink-0">
                                    <inline-svg src="icons/check"/>
                                </div>
                                <p class="ml-3 text-sm leading-5 text-gray-600">
                                    Support the project
                                </p>
                            </li>
                            <li class="mt-5 flex items-start lg:col-span-1 lg:mt-0">
                                <div class="shrink-0">
                                    <inline-svg src="icons/check"/>
                                </div>
                                <p class="ml-3 text-sm leading-5 text-gray-600">
                                    1 year license
                                </p>
                            </li>
                        </ul>
                        <p class="mt-6 text-sm text-gray-600">
                            When donating multiple times, you can manage multiple campaigns!<br>
                            Licenses aren't renewed automatically.
                        </p>
                    </div>
                </div>
                <div
                    class="py-8 px-6 text-center bg-gray-100 lg:shrink-0 lg:flex lg:flex-col lg:justify-center lg:p-12">
                    <div class="font-title mt-4 flex items-center justify-center text-5xl leading-none text-gray-900">
                        <span>€4,99</span>
                        <span class="ml-3 text-xl leading-7 font-medium text-gray-400">/ year</span>
                    </div>
                    <div class="mt-6">
                        <purchase>
                            <div class="rounded-md shadow-sm">
                                <a href="#"
                                   class="flex items-center justify-center uppercase px-5 py-3 border border-transparent text-base leading-6 font-medium rounded-md text-white bg-primary hover:bg-primary-dark focus:outline-hidden focus:ring-3 transition duration-150 ease-in-out">
                                    {{ $t('Buy shared campaign') }}
                                </a>
                            </div>
                        </purchase>
                    </div>
                    <p class="mt-4 text-sm leading-5 hidden">
                        <a href="#" class="font-medium text-gray-400 underline">
                            Learn about our membership policy
                        </a>
                    </p>
                </div>
            </div>
        </template>

        <div id="campaigns" class="bg-dark-gray2-75 p-4 rounded-lg m-auto mt-8 w-full max-w-3xl">
            <h1 class="text-2xl sm:text-3xl mb-4 text-center md:text-left">
                {{ $t('Campaigns') }}
            </h1>

            <campaign-list :user="user"></campaign-list>

            <div v-if="showPurchaseButton" class="flex items-center">
                <purchase>
                    <button type="button" class="mt-6 mdc-button mdc-button--raised">
                        <span class="mdc-button__ripple"></span>
                        {{ $t('Buy shared campaign') }}
                    </button>
                </purchase>
            </div>
            <div v-else class="flex items-center">
                <create-shared-campaign/>
            </div>
        </div>

        <div id="add-shared-campaign-container" class="m-auto w-full max-w-3xl lg:flex">
            <div class="bg-dark-gray2-75 p-4 rounded-lg mt-8 lg:mr-4 lg:flex-1">
                <add-shared-campaign :init-code="initCode" :game="redirectToGame" :redirect-to-page="redirectToPage"/>
            </div>

            <div class="bg-dark-gray2-75 p-4 rounded-lg m-auto mt-8 w-full max-w-3xl lg:ml-4 lg:flex-1">
                <request-login-link/>
            </div>
        </div>

        <template v-if="showPurchaseButton">
            <div class="mt-8 max-w-lg mx-auto rounded-lg shadow-lg overflow-hidden lg:max-w-3xl lg:flex">
                <div class="bg-white px-6 py-8 lg:shrink lg:p-10 lg:flex-1">
                    <h3 class="text-2xl text-gray-900 sm:text-3xl sm:leading-9">
                        Patreon
                    </h3>
                    <p class="mt-6 text-base text-gray-900">
                        Support the project by joining the Patreon. You'll earn my deepest gratitude.
                        You make it possible for me to maintain the tracker and keep the new features coming.
                    </p>
                    <div class="mt-8">
                        <div class="flex items-center">
                            <h4 class="shrink-0 pr-4 bg-white text-sm leading-5 tracking-wider font-semibold uppercase text-indigo-600">
                                What's included
                            </h4>
                            <div class="flex-1 border-t-2 border-gray-200"></div>
                        </div>
                        <ul class="mt-8 lg:grid lg:grid-cols-2 lg:gap-x-5 lg:gap-y-5">
                            <li class="flex items-start lg:col-span-1">
                                <div class="shrink-0">
                                    <inline-svg src="icons/check"/>
                                </div>
                                <p class="ml-3 text-sm leading-5 text-gray-700">
                                    Unlimited shared campaigns
                                </p>
                            </li>
                            <li class="mt-5 flex items-start lg:col-span-1 lg:mt-0">
                                <div class="shrink-0">
                                    <inline-svg src="icons/check"/>
                                </div>
                                <p class="ml-3 text-sm leading-5 text-gray-700">
                                    Patron shout-out
                                </p>
                            </li>
                            <li class="mt-5 flex items-start lg:col-span-1 lg:mt-0">
                                <div class="shrink-0">
                                    <inline-svg src="icons/check"/>
                                </div>
                                <p class="ml-3 text-sm leading-5 text-gray-700">
                                    Vote on new features
                                </p>
                            </li>
                            <li class="mt-5 flex items-start lg:col-span-1 lg:mt-0">
                                <div class="shrink-0">
                                    <inline-svg src="icons/check"/>
                                </div>
                                <p class="ml-3 text-sm leading-5 text-gray-700">
                                    Get notified
                                </p>
                            </li>
                        </ul>
                    </div>
                </div>
                <div
                    class="py-8 px-6 text-center bg-gray-200 lg:shrink-0 lg:flex lg:flex-col lg:justify-center lg:p-12">
                    <div class="font-title mt-4 flex items-center justify-center text-5xl leading-none text-gray-900">
                        <span>€3,00</span>
                        <span class="ml-3 text-xl leading-7 font-medium text-gray-500">/ month</span>
                    </div>
                    <becomePatronButton class="mt-8 flex justify-center theme-large"></becomePatronButton>
                </div>
            </div>
        </template>

        <div class="bg-dark-gray2-75 p-4 rounded-lg m-auto mt-8 w-full max-w-3xl">
            <h2 class="text-xl">How does it work?</h2>

            <ul class="list-disc ml-4 leading-relaxed">
                <li>Click on
                    <purchase class="inline link">
                        Add shared campaign
                    </purchase>
                </li>
                <li>After your donation you'll receive a link in your email</li>
                <li>Click on the link in the email to add your new shared campaign!</li>
                <li class="mt-3">Click on <span class="link" @click="shareCurrentStory">Share</span>
                    to give access to your party members
                </li>
                <li>All changes made by any party member will be synchronized! 🎉</li>
            </ul>

            <p class="mt-4">Local progress will be preserved when purchasing a shared campaign,
                campaign progress can be transferred between campaigns on the
                <router-link class="link" to="/settings">settings page.</router-link>
            </p>

            <p class="mt-8">If you have questions, consult the <a href="/#/faq" class="link">FAQ</a> or
                <email-me class="link">send me an e-mail.</email-me>
            </p>
        </div>

        <div v-if="showPurchaseButton" class="bg-dark-gray2-75 p-4 rounded-lg m-auto mt-8 w-full max-w-3xl">
            <h2 class="text-xl">Support the project</h2>
            <p class="text-base">
                {{ !loggedIn ? '* ' : '' }}
                All content is available for free, your local progress can be manually shared via the share button. The
                paid version provides an automatic sync feature, progress doesn't have to be shared manually anymore!
                This covers the costs maintaining this app for the community, if you enjoy using the storyline tracker,
                please consider
                <purchase class="inline link">purchasing a license.</purchase>
            </p>
        </div>
        <div v-else class="bg-dark-gray2-75 p-4 rounded-lg m-auto mt-8 w-full max-w-3xl">
            <h2 class="text-xl">Thanks for joining the Patreon! 🤩</h2>
        </div>
    </div>
</template>

<script>
import Helpers from "../services/Helpers";
import StoryRepository from "../repositories/StoryRepository";


export default {
    data() {
        return {
            loggedIn: Helpers.loggedIn(),
            user: null,
            paymentSuccess: false,
            initCode: '',
            redirectToGame: '',
            redirectToPage: 'story',
            receivedACampaignCode: false,
            url: import.meta.env.MIX_APP_URL,
            storyRepository: new StoryRepository
        }
    },
    beforeMount() {
        this.paymentSuccess = this.isPaymentSuccess();
        this.applyShareCode();
    },
    mounted() {
        Helpers.removeQueryString();
        this.setUser();
        this.$listen('campaigns-changed', this.setUser);

        if (this.receivedACampaignCode) {
            this.scrollToForm();
        }
    },
    computed: {
        showPurchaseButton() {
            return !this.user || !this.user.is_patron;
        }
    },
    methods: {
        setUser() {
            this.user = app.user;
        },
        isPaymentSuccess() {
            return location.search.includes('payment_success');
        },
        applyShareCode() {
            let parsed = Object.fromEntries(new URLSearchParams(location.search));

            if (typeof parsed.code !== 'undefined') {
                this.initCode = parsed.code.substring(0, 6);
            }

            if (typeof parsed.to_page !== 'undefined') {
                this.redirectToPage = parsed.to_page.replace(/[^a-z-_]/gi, '');
            }

            if (typeof parsed.game !== 'undefined') {
                this.redirectToGame = parsed.game;
            }

            if (typeof parsed['received-a-campaign-code'] !== 'undefined') {
                this.receivedACampaignCode = true;
            }
        },
        scrollToForm() {
            document.getElementById("add-shared-campaign-container").scrollIntoView();
        },
        shareCurrentStory() {
            if (app.campaignId === 'local') {
                this.$bus.$emit('open-share-modal');
            } else {
                this.$bus.$emit('open-share-campaign-code-modal', this.storyRepository.current());
            }
        }
    }
}
</script>
