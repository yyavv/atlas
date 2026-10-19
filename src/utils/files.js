// Turn dropped / pasted / picked files into message attachments.
//   image → { type: 'image', name, mime, data (base64, no prefix) }
//   text  → { type: 'text', name, content }
//   pdf   → { type: 'text', kind: 'pdf', name, content, pages } (text extracted by the server)

import { api } from '../services/api.js'

const MAX_TEXT_BYTES = 2 * 1024 * 1024
const MAX_PDF_BYTES = 40 * 1024 * 1024
const MAX_IMAGE_SIDE = 2048

const TEXT_EXTENSIONS = new Set(
  (
    'txt md markdown mdx json jsonl csv tsv xml yaml yml toml ini cfg conf env log ' +
    'js jsx ts tsx mjs cjs vue svelte astro html htm css scss sass less ' +
    'py rb php java kt kts scala go rs c h cc cpp hpp cs swift m mm dart lua r jl pl ' +
    'sh bash zsh fish ps1 bat cmd sql graphql gql proto dockerfile makefile gradle ' +
    'tex bib srt vtt rst adoc org svg gitignore editorconfig lock'
  ).split(' '),
)

const ext = (name) => {
  const base = name.toLowerCase().split('/').pop()
  if (!base.includes('.')) return base // e.g. Dockerfile, Makefile
  return base.split('.').pop()
}

function readAs(file, method) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader[method](file)
  })
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

// Downscale very large images — vision models resize anyway, and this keeps
// the request and the local database small.
async function imageAttachment(file) {
  let dataUrl = await readAs(file, 'readAsDataURL')
  let mime = file.type || 'image/png'
  try {
    const img = await loadImage(dataUrl)
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height))
    const needsReencode = scale < 1 || !/^image\/(png|jpeg|webp)$/.test(mime)
    if (needsReencode) {
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      mime = mime === 'image/png' ? 'image/png' : 'image/jpeg'
      dataUrl = canvas.toDataURL(mime, 0.9)
    }
  } catch {
    /* keep the original bytes */
  }
  return {
    type: 'image',
    name: file.name || 'görsel.png',
    mime,
    data: dataUrl.replace(/^data:[^;]+;base64,/, ''),
  }
}

async function textAttachment(file) {
  if (file.size > MAX_TEXT_BYTES) {
    throw new Error(`${file.name}: dosya çok büyük (en fazla 2 MB).`)
  }
  const content = await readAs(file, 'readAsText')
  if (content.includes('\u0000')) throw new Error(`${file.name}: ikili (binary) dosya desteklenmiyor.`)
  return { type: 'text', name: file.name, content }
}

async function pdfAttachment(file) {
  if (file.size > MAX_PDF_BYTES) throw new Error(`${file.name}: PDF çok büyük (en fazla 40 MB).`)
  const dataUrl = await readAs(file, 'readAsDataURL')
  try {
    const out = await api.extractFile(file.name, 'application/pdf', dataUrl)
    return { type: 'text', kind: 'pdf', name: file.name, content: out.content, pages: out.pages }
  } catch (err) {
    throw new Error(`${file.name}: ${err.message}`)
  }
}

const isPdf = (file) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name)

function isTextFile(file) {
  return (
    file.type.startsWith('text/') ||
    /json|xml|javascript|typescript|yaml|toml|sql|x-sh/.test(file.type) ||
    TEXT_EXTENSIONS.has(ext(file.name))
  )
}

export async function readFiles(fileList) {
  const attachments = []
  const errors = []
  for (const file of Array.from(fileList || [])) {
    try {
      if (file.type.startsWith('image/') && file.type !== 'image/svg+xml') {
        attachments.push(await imageAttachment(file))
      } else if (isPdf(file)) {
        attachments.push(await pdfAttachment(file))
      } else if (isTextFile(file) || file.type === '') {
        attachments.push(await textAttachment(file))
      } else {
        errors.push(`${file.name}: desteklenmeyen dosya türü.`)
      }
    } catch (err) {
      errors.push(err.message || `${file.name}: okunamadı.`)
    }
  }
  return { attachments, errors }
}

/**
 * Read a file for the knowledge base: PDFs go up as base64 (the server
 * extracts them), text files as plain text.
 */
export async function readForLibrary(file) {
  if (isPdf(file)) {
    if (file.size > MAX_PDF_BYTES) throw new Error(`${file.name}: PDF çok büyük (en fazla 40 MB).`)
    return { name: file.name, mime: 'application/pdf', data: await readAs(file, 'readAsDataURL') }
  }
  if (isTextFile(file) || file.type === '') {
    const { content } = await textAttachment(file)
    return { name: file.name, content }
  }
  throw new Error(`${file.name}: desteklenmeyen dosya türü (PDF veya metin dosyası yükleyin).`)
}

export const imageSrc = (att) => `data:${att.mime || 'image/png'};base64,${att.data}`
