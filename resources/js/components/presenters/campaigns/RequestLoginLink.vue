<template>
    <div class="mt-8 lg:mt-0" id="request-login-link">
        <h2 class="text-xl">{{ $t('Restore Purchase') }}</h2>

        <p class="mt-2">
            {{ $t('Fill in your email, you\'ll receive a link to sync your campaign.') }}
        </p>
        <form @submit="requestLoginLink" class="flex items-center">
            <text-field class="flex flex-1" id="email" :label="$t('Email')" :auto-disable="false" v-model:value="email"/>
            <div class="relative">
                <button type="submit" class="mdc-button mdc-button--raised mt-2 ml-3">
                    <span class="mdc-button__ripple"></span>
                    <span class="mdc-button__label">{{ $t('Submit') }}</span>
                </button>
            </div>
        </form>
        <loader class="mt-4" v-if="sending"></loader>
        <validation-errors :response="errors" field="email"/>
        <transition name="fade">
            <alert v-if="success" class="inline-block">
                {{ $t('An email has been sent to your inbox.') }}
            </alert>
        </transition>
    </div>
</template>

<script>
    import Csrf from "../../../services/Csrf";
    import AuthRepository from "../../../apiRepositories/AuthRepository";

    export default {
        data() {
            return {
                email: '',
                errors: null,
                success: false,
                sending: false,
                auth: new AuthRepository
            }
        },
        methods: {
            requestLoginLink(e) {
                e.preventDefault();
                if (this.sending) {
                    return;
                }
                this.sending = true;
                this.errors = null;
                this.auth.mailLoginToken(this.email).then(response => {
                    this.sending = false;
                    this.email = '';
                    this.success = true;
                    setTimeout(() => {
                        this.success = false;
                    }, 5000);
                }).catch(e => {
                    this.sending = false;
                    this.errors = e.response.data;
                });
            }
        }
    }
</script>
