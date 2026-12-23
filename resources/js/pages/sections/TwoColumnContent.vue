<template>
    <div class="flex flex-wrap" :class="{'sm:flex-row-reverse': reverse}">
        <div class="w-full sm:w-1/2 p-4 sm:p-6">
            <div class="flex items-center mb-4">
                <slot name="icon"></slot>
                <h3 class="text-3xl text-gray-800 font-bold leading-none">{{ title }}</h3>
            </div>
            <slot name="left"></slot>
        </div>
        <div class="w-full sm:w-1/2 p-6">
            <slot name="right"></slot>
        </div>
    </div>
</template>

<script>
export default {
    props: {
        title: {
            type: String,
            required: true
        },
        reverse: {
            type: Boolean,
            default: false
        }
    }
}
</script>
