<script setup lang="ts">
/** Renders one field from the content schema (copied from the live forms). Values live in `model`. */
const props = defineProps<{ field: any; model: Record<string, any>; error?: string }>()
const f = computed(() => props.field)
const opt = (o: any) => (typeof o === 'string' ? { label: o, value: o } : o)
const toggle = (id: string, v: string) => {
  const arr: string[] = props.model[id] ?? (props.model[id] = [])
  const i = arr.indexOf(v)
  i < 0 ? arr.push(v) : arr.splice(i, 1)
}
const tag = computed(() => f.value.tag ?? f.value.optionalTag ?? f.value.hint)
const fileName = (id: string) => (props.model[id] as File | undefined)?.name
const onFile = (id: string, e: Event) => {
  const file = (e.target as HTMLInputElement).files?.[0]
  props.model[id] = file
}
const input = 'w-full rounded-[14px] border border-ink/15 bg-white px-4 text-[15px] outline-none transition placeholder:text-ink/35 focus:border-ink/60 focus:ring-4 focus:ring-brand/15'
</script>

<template>
  <div class="ff">
    <!-- label -->
    <p v-if="f.label && f.type !== 'checkbox'" class="mb-2 text-[clamp(0.95rem,1vw,1.15rem)] font-medium leading-snug">
      <label :for="f.id">{{ f.label }}</label>
      <span v-if="f.required && !tag" class="text-coral">*</span>
      <span v-if="tag" class="label-mono ml-2 rounded-full border border-ink/15 px-1.5 py-0.5 text-[0.55rem] text-ink/55">{{ tag }}</span>
    </p>
    <p v-if="f.description" class="mb-3 text-sm text-ink/65">{{ f.description }}</p>

    <input v-if="['text', 'email', 'tel', 'url'].includes(f.type)" :id="f.id" v-model="model[f.id]" :type="f.type"
      :placeholder="f.placeholder" :required="f.required" :class="[input, 'h-12']">

    <textarea v-else-if="f.type === 'textarea'" :id="f.id" v-model="model[f.id]" :required="f.required" rows="6"
      :class="[input, 'py-3 leading-relaxed']" />

    <template v-else-if="f.type === 'select'">
      <div class="relative">
        <select :id="f.id" v-model="model[f.id]" :required="f.required" :class="[input, 'h-12 appearance-none pr-10']">
          <option value="" disabled>{{ f.placeholder ?? 'Select' }}</option>
          <option v-for="o in f.options" :key="opt(o).value" :value="opt(o).value">{{ opt(o).label }}</option>
        </select>
        <span class="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-ink/50" aria-hidden="true">▾</span>
      </div>
      <div v-if="f.otherField && model[f.id] === 'Other'" class="mt-2">
        <input v-model="model[f.otherField.id]" type="text" :placeholder="f.otherField.label" :class="[input, 'h-12']">
      </div>
    </template>

    <div v-else-if="f.type === 'radio'" class="grid gap-2" :class="f.options.some((o: any) => o.description) ? '' : 'sm:grid-cols-3'" role="radiogroup">
      <label v-for="o in f.options" :key="o.value"
        class="flex cursor-pointer items-start gap-3 rounded-[14px] border bg-white px-4 py-3 transition"
        :class="model[f.id] === o.value ? 'border-ink ring-4 ring-brand/15' : 'border-ink/15 hover:border-ink/40'">
        <input v-model="model[f.id]" type="radio" :name="f.id" :value="o.value" :required="f.required" class="mt-1 accent-[#00B465]">
        <span>
          <span class="block font-medium">{{ o.label }}</span>
          <span v-if="o.description" class="mt-0.5 block text-sm text-ink/60">{{ o.description }}</span>
        </span>
      </label>
    </div>

    <div v-else-if="f.type === 'checkbox-group'">
      <div class="flex flex-wrap gap-1.5">
        <button v-for="o in f.options.map(opt)" :key="o.value" type="button"
          class="rounded-full border px-3.5 py-2 text-left text-sm transition"
          :class="(model[f.id] ?? []).includes(o.value) ? 'border-ink bg-ink text-white' : 'border-ink/15 bg-white hover:border-ink/40'"
          :aria-pressed="(model[f.id] ?? []).includes(o.value)" @click="toggle(f.id, o.value)">
          {{ o.label }} <span v-if="o.note" class="opacity-60">{{ o.note }}</span>
        </button>
      </div>
      <input v-if="f.other" v-model="model[f.other.id]" type="text" :placeholder="f.other.placeholder" :class="[input, 'mt-2 h-11']">
    </div>

    <div v-else-if="f.type === 'day-chips'" class="flex flex-wrap gap-1.5">
      <button v-for="o in f.options" :key="o.value" type="button"
        class="size-14 rounded-full border text-sm font-medium transition"
        :class="(model[f.id] ?? []).includes(o.value) ? 'border-ink bg-ink text-white' : 'border-ink/15 bg-white hover:border-ink/40'"
        :aria-pressed="(model[f.id] ?? []).includes(o.value)" :aria-label="o.value" @click="toggle(f.id, o.value)">{{ o.label }}</button>
    </div>

    <div v-else-if="f.type === 'checkbox'" class="rounded-[14px] border border-ink/15 bg-white p-4">
      <p class="font-medium">{{ f.label }} <span v-if="f.tag" class="label-mono ml-1 text-[0.55rem] text-ink/55">{{ f.tag }}</span></p>
      <p v-if="f.links" class="mt-2 flex flex-wrap gap-2">
        <a v-for="l in f.links" :key="l.href" :href="l.href" target="_blank" rel="noopener" class="rounded-full border border-ink/20 px-3 py-1 text-sm hover:border-ink">{{ l.label }} ↗</a>
      </p>
      <label class="mt-3 flex cursor-pointer items-center gap-2 text-sm">
        <input v-model="model[f.id]" type="checkbox" :required="f.required" class="size-4 accent-[#00B465]">{{ f.checkboxLabel }}
      </label>
    </div>

    <div v-else-if="f.type === 'file' || f.type === 'file-group'" class="grid gap-2 sm:grid-cols-2">
      <label v-for="file in (f.files ?? [f])" :key="file.id"
        class="group flex cursor-pointer flex-col justify-between gap-6 rounded-[14px] border border-dashed bg-white p-4 transition hover:border-ink"
        :class="fileName(file.id) ? 'border-brand' : 'border-ink/25'">
        <span class="flex items-center justify-between">
          <span class="font-medium">{{ file.label }}</span>
          <span class="label-mono text-[0.55rem] text-ink/55">{{ file.tag }}</span>
        </span>
        <span class="flex items-center gap-2 text-sm text-ink/60">
          <span class="grid size-8 place-items-center rounded-full bg-paper transition group-hover:bg-brand">↑</span>
          {{ fileName(file.id) ? `${fileName(file.id)} selected, click to change` : file.text }}
        </span>
        <input type="file" class="sr-only" :accept="file.accept" @change="onFile(file.id, $event)">
      </label>
    </div>

    <p v-if="f.helper" class="mt-2 font-hand text-[1.15rem] leading-tight text-ink/60">{{ f.helper }}</p>
    <p v-if="f.footnote" class="mt-2 text-sm text-ink/55">{{ f.footnote }}</p>
    <p v-if="error" class="mt-2 text-sm font-medium text-[#c2410c]" role="alert">{{ error }}</p>
  </div>
</template>
