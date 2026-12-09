"use client";

import { useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Coins,
  Copy,
  CreditCard,
  Film,
  Hash,
  Instagram,
  Facebook,
  Layers,
  Lightbulb,
  MessageSquare,
  Music2,
  PlayCircle,
  Search,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Star,
  Truck,
  Users,
  Wallet,
} from "lucide-react";

/**
 * Marketing content playbook for Socius (`/marketing/info`).
 *
 * Frontend only. It is a working document for the content team: the pain
 * points a commerce in Venezuela actually has, and the reels, carousels and
 * stories that sell against each one. Everything here reflects features that
 * exist in the product today (multi-currency cash, Kardex, AR/AP aging, POS,
 * branches, orders and routes); no promise is made that the code does not
 * keep.
 */

type Platform = "Instagram" | "TikTok" | "Facebook";

interface ReelScript {
  title: string;
  platforms: Platform[];
  duration: string;
  format: string;
  hook: string;
  beats: string[];
  onScreen: string[];
  shots: string[];
  audio: string;
  cta: string;
  caption: string;
  hashtags: string;
}

interface CarouselSlide {
  title: string;
  body: string;
}

interface CarouselScript {
  title: string;
  platforms: Platform[];
  slides: CarouselSlide[];
  caption: string;
  cta: string;
  hashtags: string;
}

interface StoryScene {
  label: string;
  text: string;
  sticker?: string;
}

interface StorySequence {
  title: string;
  platforms: Platform[];
  goal: string;
  scenes: StoryScene[];
  cta: string;
}

interface PainPoint {
  id: string;
  category: string;
  icon: LucideIcon;
  severity: "Alto" | "Medio";
  who: string;
  title: string;
  pain: string;
  cost: string;
  solution: string;
  features: string[];
  angle: string;
  reels: ReelScript[];
  carousels: CarouselScript[];
  stories: StorySequence[];
}

/* ------------------------------------------------------------------ */
/* 1. LOS DOLORES DEL COMERCIO                                        */
/* ------------------------------------------------------------------ */

const PAINS: PainPoint[] = [
  {
    id: "caja",
    category: "Caja",
    icon: Wallet,
    severity: "Alto",
    who: "Bodegas, abastos, ferreterías y cualquier local con caja.",
    title: "La caja no cuadra al cerrar el día",
    pain:
      "Al final del turno falta plata y nadie sabe por qué. Pudo ser un vuelto mal dado, un retiro que no se anotó, un cobro en otra moneda o un empleado que olvidó registrar el pago. Se culpa al cajero, se pelea, y al día siguiente pasa lo mismo.",
    cost:
      "Cada descuadre se paga dos veces: la plata que falta y la confianza que se rompe en el equipo. Además se pierden horas revisando papelitos.",
    solution:
      "Turnos de caja con fondo inicial, cobros por moneda, retiros y un arqueo que muestra la diferencia. Si el negocio no usa turnos, el cuadre se hace por día con entradas, salidas y neto.",
    features: ["Turnos", "Fondo inicial", "Cobros por moneda", "Retiros", "Arqueo", "Diferencia"],
    angle:
      "Hablar del momento exacto del cierre: el silencio cuando la cuenta no da. Es un dolor emocional y diario.",
    reels: [
      {
        title: "El momento en que descubres que faltan 200",
        platforms: ["Instagram", "TikTok"],
        duration: "20-25 s",
        format: "POV / cámara en mano",
        hook: "POV: son las 8 de la noche, cierras la caja y faltan 200 bolívares.",
        beats: [
          "Muestras la caja abierta, el papel arrugado, la calculadora y la cara de『¿y ahora?』.",
          "Cortas a texto:『No sabes si fue un vuelto, un retiro o un cobro sin registrar』.",
          "Abres Socius en el teléfono: turno, cobros por moneda, retiros y la diferencia en una sola pantalla.",
          "Cierras con:『La caja no se discute: se cuadra』.",
        ],
        onScreen: [
          "Cierre de caja: 8:00 pm",
          "Faltan 200 Bs",
          "¿Vuelto? ¿Retiro? ¿Pago sin registrar?",
          "Turno abierto → cobros → retiros → arqueo",
          "La diferencia se ve, no se adivina",
        ],
        shots: [
          "Plano cerrado de la caja y el dinero contado.",
          "Cara del cajero mirando el papel.",
          "Grabación de pantalla del turno y el arqueo en Socius.",
        ],
        audio:
          "Audio trending de tensión que corta en seco cuando aparece la pantalla de Socius.",
        cta: "Prueba Socius 14 días gratis. Link en bio.",
        caption:
          "Si cierras la caja y no sabes por qué falta plata, el problema no es el cajero: es el sistema. En Socius cada turno abre con fondo, registra cobros y retiros, y cierra con un arqueo que muestra la diferencia. 🧾",
        hashtags:
          "#Caja #ControlDeCaja #BodegaVenezolana #Abastos #Socius #ERP #Pymes #Venezuela",
      },
    ],
    carousels: [
      {
        title: "5 señales de que tu caja te está robando (y no es un empleado)",
        platforms: ["Instagram", "Facebook"],
        slides: [
          {
            title: "Tu caja no cuadra",
            body: "Y siempre echas la culpa al cajero. Spoiler: casi nunca es el cajero.",
          },
          {
            title: "1. Cobras en varias monedas",
            body: "Efectivo, Pago Móvil y USDT en el mismo turno, sin una tasa guardada por venta.",
          },
          {
            title: "2. Los retiros se anotan en un papel",
            body: "El papel se pierde, se moja o nadie lo firma. La plata salió y no hay rastro.",
          },
          {
            title: "3. No hay fondo inicial",
            body: "Empiezas el día sin saber con cuánto abriste, así que nunca sabes cuánto deberías tener.",
          },
          {
            title: "4. El cierre es『más o menos』",
            body: "Si el cuadre se hace de memoria, la diferencia se acumula y nadie la ve.",
          },
          {
            title: "5. No hay un solo número",
            body: "Cada quien lleva su cuenta. Sin arqueo, no hay verdad.",
          },
          {
            title: "La salida",
            body: "Un turno con fondo, cobros por moneda, retiros y arqueo. La diferencia se ve y se corrige el mismo día.",
          },
          {
            title: "CTA",
            body: "Prueba Socius 14 días gratis. Sin tarjeta. Link en bio.",
          },
        ],
        caption:
          "El descuadre no siempre es un robo: casi siempre es falta de registro. Desliza y revisa cuántas de estas 5 señales tiene tu negocio. 👉",
        cta: "Guarda este carrusel y compártelo con tu socio.",
        hashtags: "#ControlDeCaja #Caja #Socius #Pymes #Venezuela",
      },
    ],
    stories: [
      {
        title: "¿Cuadras la caja todos los días?",
        platforms: ["Instagram", "Facebook"],
        goal: "Engagement + diagnóstico",
        scenes: [
          {
            label: "Story 1",
            text: "¿Cuadras la caja todos los días?",
            sticker: "Encuesta: 『Sí, siempre』 / 『Casi nunca 😅』",
          },
          {
            label: "Story 2",
            text: "Este es el arqueo de un turno en Socius: fondo, cobros por moneda, retiros y diferencia.",
            sticker: "Grabación de pantalla de 10 s",
          },
          {
            label: "Story 3",
            text: "Si tu respuesta fue『casi nunca』, tienes una fuga de plata. Te muestro cómo cerrarla.",
            sticker: "Sticker de enlace:『Probar gratis』",
          },
        ],
        cta: "Link a registro con 14 días de prueba.",
      },
    ],
  },
  {
    id: "multimoneda",
    category: "Pagos",
    icon: Coins,
    severity: "Alto",
    who: "Comercios que cobran en dólares, bolívares y USDT.",
    title: "Cobrar en varias monedas y perder en la tasa",
    pain:
      "Un cliente paga en efectivo USD, otro por Pago Móvil en bolívares y otro en USDT. Cada uno con una tasa distinta. Al final del día sumas todo y no sabes si cobraste bien o si la tasa te comió el margen.",
    cost:
      "La diferencia de tasa es invisible pero real: se pierde en cada venta y se nota recién a fin de mes, cuando no alcanza para reponer.",
    solution:
      "Una venta puede recibir abonos en varias monedas. La tasa del día se guarda en el comprobante y el arqueo cuadra por método de pago, con el equivalente en bolívares.",
    features: [
      "Abonos en varias monedas",
      "Tasa del día guardada",
      "Equivalente en Bs",
      "Arqueo por método",
      "Comprobante con detalle",
    ],
    angle:
      "Mostrar la matemática: la misma venta pagada en tres monedas y cómo queda el comprobante. Contenido muy visual.",
    reels: [
      {
        title: "3 clientes, 3 monedas, 1 venta",
        platforms: ["Instagram", "TikTok"],
        duration: "25-30 s",
        format: "Split screen / demo rápida",
        hook: "Tres clientes te pagan la misma venta en dólares, bolívares y USDT. ¿Sabes cuánto cobraste?",
        beats: [
          "Cliente 1 paga 15 USD en efectivo. Cliente 2 paga Bs 657 por Pago Móvil. Cliente 3 paga 9 USDT.",
          "Muestras el comprobante de Socius: total USD 42, tasa del día y cada abono con su moneda.",
          "Zoom al equivalente en bolívares y al arqueo por método.",
          "Cierras:『Una venta, tres monedas, un solo número』.",
        ],
        onScreen: [
          "Efectivo USD 15,00",
          "Pago Móvil Bs 657,00",
          "USDT ≈ 9,00",
          "Total: USD 42,00",
          "Tasa guardada por venta",
        ],
        shots: [
          "Mano pasando billetes, teléfono con Pago Móvil y wallet de USDT en tres tomas.",
          "Pantalla del comprobante con los tres abonos.",
          "Zoom al total y al arqueo.",
        ],
        audio: "Beat limpio y moderno, sin letra, para que se entienda el texto en pantalla.",
        cta: "Cobra en todas tus monedas sin perder la cuenta. Prueba Socius gratis.",
        caption:
          "Cobrar en varias monedas no es el problema. El problema es no saber cuánto cobraste. En Socius la tasa se guarda en el comprobante y el arqueo cuadra por método de pago. 💵💶",
        hashtags:
          "#Multimoneda #PagoMovil #USDT #Dolares #Bodega #Socius #ERP #Venezuela",
      },
    ],
    carousels: [
      {
        title: "Cómo cobrar en dólares, bolívares y USDT sin perder plata en la tasa",
        platforms: ["Instagram", "Facebook"],
        slides: [
          {
            title: "El error más caro del día",
            body: "Cobrar en tres monedas y cuadrar『a ojo』. La tasa te come el margen y no lo ves.",
          },
          {
            title: "Paso 1: una sola venta",
            body: "Registra la venta una vez. No abras tres cuentas por moneda.",
          },
          {
            title: "Paso 2: abonos por moneda",
            body: "Cada pago entra con su moneda y su importe: efectivo, Pago Móvil, USDT.",
          },
          {
            title: "Paso 3: tasa del día",
            body: "La tasa se guarda al abrir la venta. El comprobante la conserva para siempre.",
          },
          {
            title: "Paso 4: arqueo por método",
            body: "Al cerrar, ves cuánto entró por cada método. El cuadre deja de ser una adivinanza.",
          },
          {
            title: "El resultado",
            body: "Un solo total, un solo comprobante, cero discusiones al cierre.",
          },
          {
            title: "CTA",
            body: "14 días gratis, sin tarjeta. Link en bio.",
          },
        ],
        caption:
          "Si cobras en varias monedas, este carrusel te va a ahorrar plata. Guárdalo y mándaselo a tu socio. 📌",
        cta: "Comenta『TASA』y te mandamos la demo.",
        hashtags: "#Multimoneda #PagoMovil #USDT #Socius #Pymes",
      },
    ],
    stories: [
      {
        title: "¿Cómo cobras en tu negocio?",
        platforms: ["Instagram"],
        goal: "Diagnóstico de monedas",
        scenes: [
          {
            label: "Story 1",
            text: "¿En qué monedas cobras hoy?",
            sticker: "Encuesta: 『Solo Bs』 / 『Bs + USD + USDT』",
          },
          {
            label: "Story 2",
            text: "Así se ve una venta con tres abonos y la tasa guardada.",
            sticker: "Screencast del comprobante",
          },
          {
            label: "Story 3",
            text: "Si cobras en varias monedas y cuadras a mano, estás perdiendo plata sin saberlo.",
            sticker: "Enlace:『Ver cómo funciona』",
          },
        ],
        cta: "Responder『MONEDAS』para una demo.",
      },
    ],
  },
  {
    id: "metodos-pago",
    category: "Pagos",
    icon: CreditCard,
    severity: "Medio",
    who: "Comercios con Pago Móvil, efectivo, transferencia, PayPal y Binance.",
    title: "Los pagos viven en cinco chats distintos",
    pain:
      "El Pago Móvil llega por WhatsApp, el USDT por Binance, el efectivo en la gaveta y la transferencia por correo. Nadie tiene el total del día en un solo lugar, y conciliar es una tarde perdida.",
    cost:
      "Pagos que se pierden, clientes que reclaman, y horas del dueño revisando capturas de pantalla en vez de vendiendo.",
    solution:
      "Cada abono se registra con su método y su moneda. El arqueo muestra el total por método de pago, y el comprobante conserva el detalle de la venta.",
    features: ["Método por abono", "Total por método", "Comprobante", "Arqueo del día"],
    angle:
      "El caos de las capturas de pantalla. Es un dolor reconocible al instante para cualquier dueño.",
    reels: [
      {
        title: "El chat que nadie quiere abrir",
        platforms: ["Instagram", "TikTok", "Facebook"],
        duration: "20 s",
        format: "Sketch / POV",
        hook: "El chat de『ya te mandé el pago』a las 11 de la noche.",
        beats: [
          "Muestras 47 capturas de Pago Móvil sin leer y tres comprobantes de Binance.",
          "El dueño busca『¿quién pagó qué?』y no encuentra nada.",
          "Corta a Socius: cada abono con su método y el total del día por método.",
          "Cierras:『Un solo lugar. Cero capturas』.",
        ],
        onScreen: [
          "47 mensajes sin leer",
          "¿Quién pagó qué?",
          "Total por método de pago",
          "Cero capturas perdidas",
        ],
        shots: [
          "Pantalla de WhatsApp saturada.",
          "Dueño buscando en la galería.",
          "Arqueo por método en Socius.",
        ],
        audio: "Sonido de notificaciones acumulándose que corta en seco.",
        cta: "Ordena tus cobros con Socius. 14 días gratis.",
        caption:
          "Si para saber cuánto cobraste tienes que revisar 47 capturas, el problema es el sistema. En Socius cada pago entra con su método y el arqueo te da el total del día. 📲",
        hashtags: "#PagoMovil #Cobros #Socius #Pymes #Venezuela #ERP",
      },
    ],
    carousels: [
      {
        title: "Tu negocio cobra por 5 canales y tú cuadras en 5 lugares",
        platforms: ["Instagram", "Facebook"],
        slides: [
          {
            title: "El problema no es cobrar",
            body: "Es saber cuánto cobraste. Cinco canales, cinco verdades distintas.",
          },
          {
            title: "Canal 1: efectivo",
            body: "En la gaveta, sin registro, y al cierre『debería haber más』.",
          },
          {
            title: "Canal 2: Pago Móvil",
            body: "En el chat, con capturas que se pierden.",
          },
          {
            title: "Canal 3: USDT",
            body: "En Binance, con una tasa que se mueve aparte del dólar.",
          },
          {
            title: "Canal 4: transferencia",
            body: "En el correo, sin conciliar contra la venta.",
          },
          {
            title: "La solución",
            body: "Registrar el método en cada abono y ver el total por método en el arqueo.",
          },
          {
            title: "CTA",
            body: "Prueba Socius gratis y deja de conciliar en cinco lugares.",
          },
        ],
        caption:
          "Cobrar por muchos canales está bien. Cuadrar en cinco lugares, no. Desliza. 👉",
        cta: "Guarda y comparte con tu contador.",
        hashtags: "#Cobros #PagoMovil #USDT #Socius #Pymes",
      },
    ],
    stories: [
      {
        title: "¿Cuántos canales de pago tienes?",
        platforms: ["Instagram"],
        goal: "Engagement",
        scenes: [
          {
            label: "Story 1",
            text: "¿Cuántos métodos de pago aceptas?",
            sticker: "Encuesta: 『1-2』 / 『3 o más 😵』",
          },
          {
            label: "Story 2",
            text: "Así se ve el total del día por método en Socius.",
            sticker: "Screencast del arqueo",
          },
          {
            label: "Story 3",
            text: "Si tienes 3 o más, necesitas un solo lugar para cuadrar.",
            sticker: "Enlace:『Probar gratis』",
          },
        ],
        cta: "Responder『PAGOS』para demo.",
      },
    ],
  },
  {
    id: "inventario",
    category: "Inventario",
    icon: Boxes,
    severity: "Alto",
    who: "Bodegas, abastos, ferreterías, farmacias y tiendas con stock.",
    title: "El inventario dice 10 y el estante tiene 7",
    pain:
      "El sistema (o el cuaderno) dice que hay 10, pero en el estante hay 7. No sabes si fue merma, robo, una venta sin registrar o una compra que nunca se cargó. Y el cliente se va sin su producto.",
    cost:
      "Ventas perdidas por『no hay』cuando sí hay, y plata dormida en productos que no rotan. El inventario deja de ser confiable y nadie lo usa.",
    solution:
      "Kardex con entradas, salidas, ajustes, ventas y devoluciones, cada movimiento con saldo anterior y nuevo. Stock mínimo y lista de『por reponer』para no quedar mal.",
    features: [
      "Kardex",
      "Entradas y salidas",
      "Ajustes",
      "Devoluciones",
      "Saldo anterior/nuevo",
      "Stock mínimo",
      "Por reponer",
    ],
    angle:
      "El contraste entre el número del sistema y el estante. Muy fácil de grabar y de entender.",
    reels: [
      {
        title: "Cuando el sistema dice 10 pero el estante dice 7",
        platforms: ["Instagram", "TikTok"],
        duration: "25 s",
        format: "Before / after",
        hook: "El sistema dice 10. El estante dice 7. ¿A quién le crees?",
        beats: [
          "Muestras el sistema con『10 unidades』y el estante con 7.",
          "Texto:『¿Merma? ¿Robo? ¿Venta sin registrar?』.",
          "Abres el Kardex: cada movimiento con saldo anterior y nuevo, venta, ajuste y devolución.",
          "Cierras:『Si no sabes qué pasó, no tienes inventario: tienes una suposición』.",
        ],
        onScreen: [
          "Sistema: 10",
          "Estante: 7",
          "Kardex: entrada, salida, ajuste, venta, devolución",
          "Saldo anterior → saldo nuevo",
        ],
        shots: [
          "Plano del estante contando unidades.",
          "Pantalla del Kardex con el historial.",
          "Zoom al saldo anterior y nuevo.",
        ],
        audio: "Beat de misterio que resuelve al mostrar el Kardex.",
        cta: "Controla tu stock de verdad. Prueba Socius gratis.",
        caption:
          "Un inventario que no cuadra no es un inventario: es una suposición. Con el Kardex de Socius ves cada movimiento y el saldo antes y después. 📦",
        hashtags: "#Inventario #Kardex #Stock #Bodega #Socius #ERP #Venezuela",
      },
    ],
    carousels: [
      {
        title: "7 razones por las que tu inventario nunca cuadra",
        platforms: ["Instagram", "Facebook"],
        slides: [
          {
            title: "No es mala suerte",
            body: "Es falta de trazabilidad. Estas son las 7 fugas más comunes.",
          },
          { title: "1. Ventas sin registrar", body: "La venta salió, el stock no bajó." },
          { title: "2. Compras sin cargar", body: "Llegó mercancía y nunca entró al sistema." },
          { title: "3. Mermas sin ajuste", body: "Se dañó, se venció, se perdió: nadie lo anotó." },
          { title: "4. Devoluciones olvidadas", body: "El cliente devolvió y el stock no volvió." },
          { title: "5. Sin stock mínimo", body: "Te enteras de que no hay cuando el cliente ya está en el mostrador." },
          { title: "6. Sin historial", body: "No puedes ver qué pasó ayer, ni quién lo hizo." },
          { title: "7. Cuaderno y Excel", body: "Dos verdades que nunca coinciden." },
          {
            title: "La salida",
            body: "Kardex con cada movimiento y su saldo. Stock mínimo y『por reponer』.",
          },
          { title: "CTA", body: "14 días gratis. Link en bio." },
        ],
        caption:
          "Si tu inventario nunca cuadra, no busques culpables: busca trazabilidad. Desliza y revisa las 7 fugas. 📦",
        cta: "Guarda y comparte con tu encargado de depósito.",
        hashtags: "#Inventario #Kardex #Stock #Socius #Pymes",
      },
    ],
    stories: [
      {
        title: "Antes y después del Kardex",
        platforms: ["Instagram"],
        goal: "Mostrar el feature",
        scenes: [
          {
            label: "Story 1",
            text: "Antes:『creo que hay 10』. Después:『hay 7, y sé por qué』.",
            sticker: "Antes / después",
          },
          {
            label: "Story 2",
            text: "Cada movimiento con saldo anterior y nuevo. Sin adivinar.",
            sticker: "Screencast del Kardex",
          },
          {
            label: "Story 3",
            text: "Controla tu stock desde el teléfono.",
            sticker: "Enlace:『Probar gratis』",
          },
        ],
        cta: "Responder『STOCK』para una demo.",
      },
    ],
  },
  {
    id: "por-pagar",
    category: "Por pagar",
    icon: ClipboardList,
    severity: "Alto",
    who: "Comercios que compran a crédito a proveedores.",
    title: "El proveedor llama porque se te venció la factura",
    pain:
      "Compraste a crédito, la factura se venció y no te diste cuenta. El proveedor llama, te corta el crédito o te sube el precio. No sabes cuánto debes en total ni cuándo vence cada cosa.",
    cost:
      "Perder el crédito con un proveedor clave encarece toda la reposición. Y una llamada incómoda vale más que la factura.",
    solution:
      "Las compras suben el stock y, si son a crédito, quedan como saldo con el proveedor. Cuentas por pagar muestra vencimientos y antigüedad: corriente, más de 60 días y sin vencimiento.",
    features: [
      "Compras a crédito",
      "Saldo por proveedor",
      "Vencimientos",
      "Antigüedad",
      "Corriente / +60 días",
    ],
    angle:
      "La llamada del proveedor. Un dolor social y de negocio que todo dueño vivió.",
    reels: [
      {
        title: "El proveedor que llama porque se te olvidó pagar",
        platforms: ["Instagram", "TikTok"],
        duration: "25 s",
        format: "Sketch telefónico",
        hook: "Suena el teléfono:『Hola, te llamo por la factura que venció hace 12 días』.",
        beats: [
          "Cara del dueño buscando la factura en un montón de papeles.",
          "Texto:『No sabes cuánto debes ni desde cuándo』.",
          "Abres Socius: saldo por proveedor, vencimientos y antigüedad.",
          "Cierras:『Pagar a tiempo también es un activo』.",
        ],
        onScreen: [
          "Factura vencida hace 12 días",
          "¿Cuánto debo? ¿A quién?",
          "Cuentas por pagar: corriente / +60 días",
          "Pagar a tiempo = crédito vivo",
        ],
        shots: [
          "Teléfono sonando.",
          "Papeles desordenados.",
          "Pantalla de cuentas por pagar en Socius.",
        ],
        audio: "Tono de llamada que corta cuando aparece la pantalla.",
        cta: "Ordena tus pagos con Socius. 14 días gratis.",
        caption:
          "Quedar mal con un proveedor cuesta más que la factura: te corta el crédito. En Socius ves saldo, vencimientos y antigüedad en una sola lista. 🧾",
        hashtags: "#Proveedores #CuentasPorPagar #Socius #Pymes #Venezuela",
      },
    ],
    carousels: [
      {
        title: "Cuánto debes y a quién: el Excel que te está costando proveedores",
        platforms: ["Instagram", "Facebook"],
        slides: [
          {
            title: "El problema",
            body: "Compras a crédito, pero no tienes una sola lista de lo que debes.",
          },
          {
            title: "Lo que pasa",
            body: "Se vence una factura, el proveedor reclama y tú te enteras tarde.",
          },
          {
            title: "Lo que cuesta",
            body: "Te cortan el crédito, te suben el precio o te dejan de surtir.",
          },
          {
            title: "Lo que necesitas",
            body: "Saldo por proveedor, con vencimiento y antigüedad de la deuda.",
          },
          {
            title: "En Socius",
            body: "La compra sube el stock y, si es a crédito, queda como saldo pendiente.",
          },
          {
            title: "El resultado",
            body: "Pagas a tiempo, mantienes el crédito y negocias mejor.",
          },
          {
            title: "CTA",
            body: "Prueba Socius 14 días gratis. Link en bio.",
          },
        ],
        caption:
          "Mantener el crédito de un proveedor vale más que ahorrarte una llamada. Ordena tus cuentas por pagar. 📉",
        cta: "Guarda y comparte con el que maneja las compras.",
        hashtags: "#Proveedores #Compras #Socius #Pymes",
      },
    ],
    stories: [
      {
        title: "¿Sabes cuánto debes ahora mismo?",
        platforms: ["Instagram"],
        goal: "Diagnóstico",
        scenes: [
          {
            label: "Story 1",
            text: "Sin mirar ningún papel: ¿sabes cuánto debes a proveedores hoy?",
            sticker: "Encuesta: 『Sí』 / 『Ni idea 😅』",
          },
          {
            label: "Story 2",
            text: "Así se ve la lista de cuentas por pagar con vencimientos.",
            sticker: "Screencast",
          },
          {
            label: "Story 3",
            text: "Pagar a tiempo te mantiene surtido.",
            sticker: "Enlace:『Probar gratis』",
          },
        ],
        cta: "Responder『PAGAR』para demo.",
      },
    ],
  },
  {
    id: "por-cobrar",
    category: "Por cobrar",
    icon: Users,
    severity: "Alto",
    who: "Comercios que venden fiado o a crédito.",
    title: "El cuaderno del fiado se está comiendo tu plata",
    pain:
      "Vendes fiado en un cuaderno. Algunos clientes deben desde hace meses, no sabes la antigüedad de cada deuda ni cuánto te deben en total. Cobrar se vuelve incómodo y muchos no pagan.",
    cost:
      "Plata que no entra, clientes que se enfrían y discusiones por『yo ya te pagué』. La cartera se vuelve un problema personal.",
    solution:
      "Cartera con límite de crédito y saldo por cliente. Estado de cuenta con cada venta y abono, y antigüedad de la deuda: corriente, más de 60 días y sin vencimiento.",
    features: [
      "Límite de crédito",
      "Saldo por cliente",
      "Estado de cuenta",
      "Abonos",
      "Antigüedad",
      "Corriente / +60 días",
    ],
    angle:
      "El cuaderno como símbolo. Todo comerciante que fía lo tiene. Reemplazarlo es la promesa.",
    reels: [
      {
        title: "El cuaderno del fiado vs. el estado de cuenta",
        platforms: ["Instagram", "TikTok"],
        duration: "25-30 s",
        format: "Comparación",
        hook: "Este cuaderno tiene más plata que tu cuenta bancaria. Y no puedes cobrarla.",
        beats: [
          "Muestras el cuaderno con nombres y montos tachados.",
          "Texto:『¿Quién debe? ¿Desde cuándo? ¿Cuánto?』.",
          "Abres el estado de cuenta de un cliente: ventas, abonos y saldo.",
          "Cierras:『El fiado no se elimina: se ordena』.",
        ],
        onScreen: [
          "『Me debe desde enero』",
          "¿Cuánto te deben en total?",
          "Estado de cuenta por cliente",
          "Corriente / +60 días",
        ],
        shots: [
          "Cuaderno con nombres.",
          "Dedo señalando una deuda vieja.",
          "Pantalla del estado de cuenta en Socius.",
        ],
        audio: "Beat nostálgico que cambia a moderno al mostrar Socius.",
        cta: "Ordena tu cartera sin perder clientes. Prueba Socius gratis.",
        caption:
          "Vender fiado no es el problema. No saber cuánto te deben, sí. En Socius cada cliente tiene su estado de cuenta con ventas, abonos y antigüedad. 📒➡️📱",
        hashtags: "#Fiado #CuentasPorCobrar #Cartera #Socius #Pymes #Venezuela",
      },
    ],
    carousels: [
      {
        title: "Cómo dejar de perseguir clientes que te deben",
        platforms: ["Instagram", "Facebook"],
        slides: [
          {
            title: "El fiado sin control",
            body: "Cuaderno, memoria y WhatsApp. Nadie sabe la verdad completa.",
          },
          {
            title: "Lo que duele",
            body: "Cobrar se vuelve incómodo y la deuda vieja se vuelve『mejor no la cobro』.",
          },
          {
            title: "Paso 1: límite de crédito",
            body: "Cada cliente tiene un tope. Vendes sin miedo y sin excederte.",
          },
          {
            title: "Paso 2: estado de cuenta",
            body: "Cada venta y cada abono quedan registrados con fecha.",
          },
          {
            title: "Paso 3: antigüedad",
            body: "Ves qué está corriente y qué pasó de 60 días.",
          },
          {
            title: "El resultado",
            body: "Cobras con datos, no con vergüenza. Y conservas al cliente.",
          },
          {
            title: "CTA",
            body: "14 días gratis. Link en bio.",
          },
        ],
        caption:
          "El fiado no se elimina: se ordena. Con límite, estado de cuenta y antigüedad, cobras sin pelear. 📊",
        cta: "Guarda y mándaselo al que lleva la cartera.",
        hashtags: "#Fiado #CuentasPorCobrar #Cartera #Socius #Pymes",
      },
    ],
    stories: [
      {
        title: "¿Cuánto te deben hoy?",
        platforms: ["Instagram"],
        goal: "Dolor + engagement",
        scenes: [
          {
            label: "Story 1",
            text: "¿Cuánto te deben hoy en fiado?",
            sticker: "Encuesta: 『Menos de 100 USD』 / 『Más de 100 😬』",
          },
          {
            label: "Story 2",
            text: "Así se ve un estado de cuenta con ventas, abonos y saldo.",
            sticker: "Screencast del cliente",
          },
          {
            label: "Story 3",
            text: "Cobra con datos, no con memoria.",
            sticker: "Enlace:『Probar gratis』",
          },
        ],
        cta: "Responder『FIADO』para demo.",
      },
    ],
  },
  {
    id: "pos",
    category: "POS",
    icon: ShoppingCart,
    severity: "Medio",
    who: "Locales con mostrador, colas y ventas a crédito.",
    title: "La cola de 6 personas y el POS que no ayuda",
    pain:
      "En hora pico el POS se traba, no avisa que no hay stock y las ventas a crédito con cuotas se anotan en otro lado. El cliente espera, se impacienta y a veces se va.",
    cost:
      "Cada minuto de cola es una venta que se enfría. Y la venta a crédito sin registro se convierte en un fiado que nadie cobra.",
    solution:
      "POS con productos, materiales y servicios, que valida stock. La venta a crédito registra pago inicial, cuotas quincenales y fecha de la primera cuota en la misma operación.",
    features: [
      "Productos / materiales / servicios",
      "Valida stock",
      "Venta a crédito",
      "Pago inicial",
      "Cuotas quincenales",
      "Primera cuota",
    ],
    angle:
      "La cola como enemigo. Contenido con reloj y ritmo rápido.",
    reels: [
      {
        title: "La cola de 6 y el POS que sí ayuda",
        platforms: ["Instagram", "TikTok"],
        duration: "20-25 s",
        format: "Time-lapse / ritmo rápido",
        hook: "Son las 12 del mediodía y hay 6 personas en la cola.",
        beats: [
          "Time-lapse de la cola y del cajero buscando precios.",
          "Corta a Socius: producto, stock validado, cobro y listo.",
          "Muestra la venta a crédito con pago inicial y cuotas.",
          "Cierras:『La cola se mueve cuando el sistema ayuda』.",
        ],
        onScreen: [
          "12:00 pm · 6 en cola",
          "Producto → stock → cobro",
          "Venta a crédito: inicial + cuotas",
          "Siguiente, por favor",
        ],
        shots: [
          "Time-lapse del mostrador.",
          "Dedo tocando productos en el POS.",
          "Pantalla de cuotas quincenales.",
        ],
        audio: "Beat rápido con reloj de fondo.",
        cta: "Acelera tu mostrador. Prueba Socius gratis.",
        caption:
          "La cola no se resuelve contratando a otra persona: se resuelve con un POS que valida stock y cobra rápido, incluso a crédito. ⚡",
        hashtags: "#POS #PuntoDeVenta #Cola #Socius #Pymes #Venezuela",
      },
    ],
    carousels: [
      {
        title: "Vender a crédito sin perder el hilo (ni la plata)",
        platforms: ["Instagram", "Facebook"],
        slides: [
          {
            title: "La venta a crédito",
            body: "Es la que más vende y la que más se olvida de registrar.",
          },
          {
            title: "El error",
            body: "Anotar la cuota en un papel aparte del POS.",
          },
          {
            title: "En Socius",
            body: "La venta a crédito sale del mismo POS, con pago inicial.",
          },
          {
            title: "Las cuotas",
            body: "Quincenales, con fecha de la primera cuota desde el inicio.",
          },
          {
            title: "El stock",
            body: "El POS valida existencia antes de cobrar. Sin『no hay』sorpresa.",
          },
          {
            title: "El resultado",
            body: "Vendes más, cobras ordenado y el inventario sigue cuadrado.",
          },
          {
            title: "CTA",
            body: "14 días gratis. Link en bio.",
          },
        ],
        caption:
          "Vender a crédito no tiene que ser un dolor de cabeza. Del mismo POS salen la venta, las cuotas y el stock. 🛒",
        cta: "Guarda y comparte con tu cajero.",
        hashtags: "#POS #Credito #Cuotas #Socius #Pymes",
      },
    ],
    stories: [
      {
        title: "Hora pico en el mostrador",
        platforms: ["Instagram", "TikTok"],
        goal: "Mostrar velocidad",
        scenes: [
          {
            label: "Story 1",
            text: "Hora pico: 6 personas en cola. ¿Tu POS aguanta?",
            sticker: "Encuesta: 『Sí』 / 『Sufre 😅』",
          },
          {
            label: "Story 2",
            text: "Producto, stock, cobro. Y si es a crédito, cuotas en el mismo lugar.",
            sticker: "Screencast rápido",
          },
          {
            label: "Story 3",
            text: "Mueve la cola sin contratar a nadie más.",
            sticker: "Enlace:『Probar gratis』",
          },
        ],
        cta: "Responder『POS』para demo.",
      },
    ],
  },
  {
    id: "sucursales",
    category: "Sucursales",
    icon: Building2,
    severity: "Medio",
    who: "Comercios con 2 o más locales.",
    title: "Tienes 3 locales y no sabes cuál gana",
    pain:
      "Cada sucursal lleva su caja y su inventario por separado. No sabes qué local vende más, cuál pierde, quién retiró plata o por qué a uno le falta stock. Todo se compara『a ojo』.",
    cost:
      "Se mantiene abierta una sucursal que pierde plata y se descapitaliza la que gana. Las decisiones se toman tarde.",
    solution:
      "Cada sucursal se maneja aparte, con su caja, su inventario y su gente. La suscripción incluye una sucursal; cada adicional suma capacidad con empleados incluidos.",
    features: ["Sucursal por local", "Caja propia", "Inventario propio", "Empleados", "Capacidad del plan"],
    angle:
      "El dueño que visita sus locales y no tiene una foto real. Dolor de control, no de operación.",
    reels: [
      {
        title: "Tienes 3 locales y ni idea de cuál gana",
        platforms: ["Instagram", "TikTok"],
        duration: "25 s",
        format: "Recorrido por locales",
        hook: "Tienes 3 locales y solo sabes cómo va el que visitaste hoy.",
        beats: [
          "Tomas rápidas de tres locales distintos.",
          "Texto:『¿Cuál gana? ¿Cuál pierde? Ni idea』.",
          "Abres Socius: cada sucursal con su caja, su stock y su gente.",
          "Cierras:『No puedes dirigir lo que no puedes ver』.",
        ],
        onScreen: [
          "Local 1 · Local 2 · Local 3",
          "¿Cuál gana?",
          "Cada sucursal con su caja y su inventario",
          "Decide con números, no con visitas",
        ],
        shots: [
          "Fachadas de tres locales.",
          "Dueño mirando el teléfono.",
          "Pantalla de sucursales en Socius.",
        ],
        audio: "Beat corporativo moderno.",
        cta: "Controla todas tus sucursales. Prueba Socius gratis.",
        caption:
          "Con 3 locales y un solo cuaderno, diriges a ciegas. En Socius cada sucursal tiene su caja, su inventario y su gente. 🏪",
        hashtags: "#Sucursales #MultiLocal #Socius #ERP #Pymes #Venezuela",
      },
    ],
    carousels: [
      {
        title: "Cómo saber qué sucursal te está haciendo perder plata",
        platforms: ["Instagram", "Facebook"],
        slides: [
          {
            title: "Más locales, más ruido",
            body: "Cada uno con su caja y su inventario, y tú sin una foto completa.",
          },
          {
            title: "La trampa",
            body: "Comparar『a ojo』y mantener abierto lo que no rinde.",
          },
          {
            title: "Lo que necesitas",
            body: "Cada sucursal separada, con su caja y su stock.",
          },
          {
            title: "En Socius",
            body: "La cuenta incluye una sucursal; cada adicional suma capacidad con empleados.",
          },
          {
            title: "El resultado",
            body: "Ves qué local vende, qué local pierde y dónde poner el esfuerzo.",
          },
          {
            title: "CTA",
            body: "14 días gratis. Link en bio.",
          },
        ],
        caption:
          "Abrir sucursales es fácil. Saber cuál gana, no. Sepáralas y decide con números. 🏬",
        cta: "Guarda y comparte con tu socio.",
        hashtags: "#Sucursales #MultiLocal #Socius #Pymes",
      },
    ],
    stories: [
      {
        title: "¿Cuántos locales tienes?",
        platforms: ["Instagram"],
        goal: "Segmentar audiencia",
        scenes: [
          {
            label: "Story 1",
            text: "¿Cuántos locales tienes?",
            sticker: "Encuesta: 『1』 / 『2 o más』",
          },
          {
            label: "Story 2",
            text: "Cada sucursal con su caja, su inventario y su gente.",
            sticker: "Screencast de sucursales",
          },
          {
            label: "Story 3",
            text: "Si tienes 2 o más, necesitas verlas juntas.",
            sticker: "Enlace:『Probar gratis』",
          },
        ],
        cta: "Responder『SUCURSAL』para demo.",
      },
    ],
  },
  {
    id: "pedidos",
    category: "Pedidos",
    icon: Truck,
    severity: "Medio",
    who: "Tiendas con delivery, encomiendas y catálogo online.",
    title: "El DM que se perdió y el cliente que se fue",
    pain:
      "Los pedidos llegan por DM, se mezclan con los chats y se pierden. Las entregas se coordinan de memoria y las encomiendas por MRW o Zoom se despachan sin número de guía. El cliente pregunta y nadie sabe dónde va.",
    cost:
      "Pedidos perdidos, entregas tarde y clientes que no vuelven. El delivery se vuelve un caos en vez de un canal de venta.",
    solution:
      "Catálogo online por enlace, bandeja de pedidos con estados y conversión a venta. Rutas de entrega con agencias y número de guía.",
    features: [
      "Catálogo por enlace",
      "Bandeja de pedidos",
      "Estados",
      "Conversión a venta",
      "Rutas",
      "Agencias y guía",
    ],
    angle:
      "El DM perdido. Dolor cotidiano y muy visual para tiendas que venden por Instagram.",
    reels: [
      {
        title: "El DM que se perdió",
        platforms: ["Instagram", "TikTok"],
        duration: "25 s",
        format: "Sketch",
        hook: "『Hola, ¿sigue disponible?』… tres días después.",
        beats: [
          "Muestras el DM enterrado entre 80 chats.",
          "Texto:『El pedido se perdió. El cliente también』.",
          "Abres la bandeja de pedidos de Socius: estado, cliente y entrega.",
          "Cierras:『De DM a pedido entregado, sin perder ninguno』.",
        ],
        onScreen: [
          "『¿Sigue disponible?』",
          "3 días después…",
          "Bandeja de pedidos",
          "Preparando → despachado → entregado",
        ],
        shots: [
          "Chat de Instagram saturado.",
          "Cliente cerrando el chat.",
          "Bandeja de pedidos en Socius.",
        ],
        audio: "Sonido de mensaje enviado y silencio incómodo.",
        cta: "Ordena tus pedidos. Prueba Socius gratis.",
        caption:
          "Cada DM sin responder es una venta que se va. Con el catálogo y la bandeja de pedidos de Socius, el pedido deja de perderse. 📦🚚",
        hashtags: "#Pedidos #Delivery #CatalogoOnline #Socius #Pymes #Venezuela",
      },
    ],
    carousels: [
      {
        title: "De DM a pedido entregado sin perder ninguno",
        platforms: ["Instagram", "Facebook"],
        slides: [
          {
            title: "Vendes por DM",
            body: "Y cada chat es un pedido en potencia… o un pedido perdido.",
          },
          {
            title: "El caos",
            body: "Pedidos mezclados, entregas de memoria y encomiendas sin guía.",
          },
          {
            title: "Paso 1: catálogo",
            body: "Un enlace con tus productos y precios. El cliente elige solo.",
          },
          {
            title: "Paso 2: bandeja",
            body: "Cada pedido con su estado: preparando, despachado, entregado.",
          },
          {
            title: "Paso 3: conversión",
            body: "El pedido confirmado se convierte en venta, con su stock.",
          },
          {
            title: "Paso 4: ruta y guía",
            body: "Agrupa entregas por ruta y registra la agencia y el número de guía.",
          },
          {
            title: "CTA",
            body: "14 días gratis. Link en bio.",
          },
        ],
        caption:
          "Tu tienda no necesita más DMs: necesita un lugar donde el pedido no se pierda. 🛍️",
        cta: "Guarda y comparte con tu equipo de despacho.",
        hashtags: "#Pedidos #Delivery #Catalogo #Socius #Pymes",
      },
    ],
    stories: [
      {
        title: "¿Cuántos pedidos pierdes por DM?",
        platforms: ["Instagram", "TikTok"],
        goal: "Dolor + demo",
        scenes: [
          {
            label: "Story 1",
            text: "¿Cuántos pedidos se te perdieron esta semana en los DMs?",
            sticker: "Encuesta: 『Ninguno』 / 『Varios 😬』",
          },
          {
            label: "Story 2",
            text: "Catálogo por enlace + bandeja de pedidos + rutas con guía.",
            sticker: "Screencast del flujo",
          },
          {
            label: "Story 3",
            text: "De DM a entregado, sin perder clientes.",
            sticker: "Enlace:『Probar gratis』",
          },
        ],
        cta: "Responder『PEDIDO』para demo.",
      },
    ],
  },
  {
    id: "finanzas",
    category: "Finanzas",
    icon: BarChart3,
    severity: "Alto",
    who: "Todo comercio que mezcla ventas, compras y gastos.",
    title: "Vendiste mucho y no sabes si ganaste",
    pain:
      "El día fue bueno: vendiste bastante. Pero entre compras, reposición y gastos, no sabes si ganaste o solo moviste plata. El『resultado』se calcula a fin de mes y casi siempre tarde.",
    cost:
      "Se toman decisiones con la sensación, no con números: se repone de más, se ajusta el precio mal y se descapitaliza el negocio.",
    solution:
      "Reporte de ventas y compras del período, con el resultado (ventas − compras) y el historial de tasas. Un número claro, no una sensación.",
    features: ["Ventas del período", "Compras del período", "Resultado", "Historial de tasas", "Filtro por fechas"],
    angle:
      "La diferencia entre vender y ganar. Un concepto que educa y posiciona a Socius como aliado.",
    reels: [
      {
        title: "Vendiste 10.000 y no sabes si ganaste",
        platforms: ["Instagram", "TikTok"],
        duration: "25-30 s",
        format: "Explicativo / pizarra",
        hook: "Vendiste 10.000 este mes. ¿Ganaste? No sabes.",
        beats: [
          "Escribes『Ventas: 10.000』en la pizarra y luego『Compras: ?』.",
          "Texto:『Vender no es ganar』.",
          "Abres Socius: ventas, compras y resultado del período.",
          "Cierras:『Primero el número, después la decisión』.",
        ],
        onScreen: [
          "Ventas: 10.000",
          "Compras: ?",
          "Resultado = ventas − compras",
          "Decide con números",
        ],
        shots: [
          "Pizarra con números.",
          "Dueño confundido.",
          "Reporte de finanzas en Socius.",
        ],
        audio: "Beat de oficina moderno.",
        cta: "Conoce tu resultado real. Prueba Socius gratis.",
        caption:
          "Vender mucho no es ganar mucho. En Socius ves ventas, compras y resultado del período en una sola pantalla. 📊",
        hashtags: "#Finanzas #Rentabilidad #Socius #ERP #Pymes #Venezuela",
      },
    ],
    carousels: [
      {
        title: "Ventas no es ganancia: el error que cierra negocios",
        platforms: ["Instagram", "Facebook"],
        slides: [
          {
            title: "El error",
            body: "Mirar solo lo que entró por caja y llamarlo『ganancia』.",
          },
          {
            title: "La trampa",
            body: "Reponer de más, bajar precios sin margen y descapitalizarte.",
          },
          {
            title: "Lo que falta",
            body: "Restar las compras del período para ver el resultado real.",
          },
          {
            title: "En Socius",
            body: "Ventas del período, compras del período y resultado en una vista.",
          },
          {
            title: "Las tasas",
            body: "Historial de tasas para entender cuánto cambió el valor de lo cobrado.",
          },
          {
            title: "El resultado",
            body: "Decisiones con números, no con sensación.",
          },
          {
            title: "CTA",
            body: "14 días gratis. Link en bio.",
          },
        ],
        caption:
          "Si no restas las compras, no estás midiendo ganancia: estás midiendo movimiento. 📉",
        cta: "Guarda y comparte con tu contador.",
        hashtags: "#Finanzas #Rentabilidad #Socius #Pymes",
      },
    ],
    stories: [
      {
        title: "¿Sabes tu resultado del mes?",
        platforms: ["Instagram"],
        goal: "Educar",
        scenes: [
          {
            label: "Story 1",
            text: "¿Sabes cuánto ganaste este mes (ventas menos compras)?",
            sticker: "Encuesta: 『Sí』 / 『Solo sé cuánto vendí』",
          },
          {
            label: "Story 2",
            text: "Ventas, compras y resultado del período en una vista.",
            sticker: "Screencast de finanzas",
          },
          {
            label: "Story 3",
            text: "Vender no es ganar. Mide el resultado.",
            sticker: "Enlace:『Probar gratis』",
          },
        ],
        cta: "Responder『FINANZAS』para demo.",
      },
    ],
  },
  {
    id: "migracion",
    category: "Migración",
    icon: BookOpen,
    severity: "Medio",
    who: "Comercios que aún usan cuaderno, Excel y WhatsApp.",
    title: "Todo en cuadernos, Excel y WhatsApp",
    pain:
      "La venta en el cuaderno, el stock en Excel y los pedidos en WhatsApp. La información vive en tres lugares que no se hablan. Cuando quieres saber algo, tienes que preguntarle a tres personas.",
    cost:
      "Decisiones lentas, errores repetidos y una sensación constante de que el negocio se te escapa de las manos.",
    solution:
      "Un solo sistema donde la venta, la compra, el stock y la caja salen del mismo movimiento. Lo que cobras, lo que compras y lo que tienes en depósito quedan conectados.",
    features: ["Venta", "Compra", "Stock", "Caja", "Mismo movimiento"],
    angle:
      "La migración como alivio, no como sacrificio.『No tienes que cambiar cómo vendes: tienes que dejar de anotarlo en tres lugares』.",
    reels: [
      {
        title: "Tu negocio no necesita más Excel",
        platforms: ["Instagram", "TikTok", "Facebook"],
        duration: "25 s",
        format: "Antes / después",
        hook: "Tu negocio no necesita más Excel. Necesita dejar de anotar lo mismo en tres lugares.",
        beats: [
          "Muestras cuaderno, Excel y WhatsApp abiertos al mismo tiempo.",
          "Texto:『Tres lugares, tres verdades, cero claridad』.",
          "Abres Socius: venta, compra, stock y caja en un solo movimiento.",
          "Cierras:『Un negocio, un sistema』.",
        ],
        onScreen: [
          "Cuaderno",
          "Excel",
          "WhatsApp",
          "Un solo sistema",
          "Venta → stock → caja",
        ],
        shots: [
          "Escritorio con cuaderno, laptop y teléfono.",
          "Manos pasando de uno a otro.",
          "Vista unificada en Socius.",
        ],
        audio: "Beat que simplifica: de ruido a calma.",
        cta: "Pasa de Excel a Socius en 14 días gratis.",
        caption:
          "No necesitas saber de sistemas. Necesitas que la venta, el stock y la caja dejen de vivir en tres lugares. Eso es Socius. 🧭",
        hashtags: "#Excel #Digitalizacion #Socius #ERP #Pymes #Venezuela",
      },
    ],
    carousels: [
      {
        title: "5 cosas que tu cuaderno no puede hacer",
        platforms: ["Instagram", "Facebook"],
        slides: [
          {
            title: "El cuaderno tiene límites",
            body: "No es un ataque: es física. Un cuaderno no avisa, no suma solo y no se consulta desde otro lado.",
          },
          { title: "1. Avisarte que falta stock", body: "El cuaderno no conoce el stock mínimo." },
          { title: "2. Cuadrar la caja por moneda", body: "No separa efectivo, Pago Móvil ni USDT." },
          { title: "3. Mostrar la deuda por antigüedad", body: "No distingue corriente de +60 días." },
          { title: "4. Convertir un pedido en venta", body: "El pedido vive en el chat, no en el negocio." },
          { title: "5. Darte un resultado del período", body: "No resta compras ni calcula ganancia." },
          {
            title: "La salida",
            body: "Un sistema donde venta, compra, stock y caja salen del mismo movimiento.",
          },
          { title: "CTA", body: "14 días gratis. Link en bio." },
        ],
        caption:
          "El cuaderno fue suficiente hasta que el negocio creció. Ahora necesitas un sistema. 🧾➡️💻",
        cta: "Guarda y comparte con quien aún anota todo a mano.",
        hashtags: "#Excel #Digitalizacion #Socius #Pymes",
      },
    ],
    stories: [
      {
        title: "¿Dónde vive tu información?",
        platforms: ["Instagram"],
        goal: "Reflexión",
        scenes: [
          {
            label: "Story 1",
            text: "¿Dónde tienes la información de tu negocio?",
            sticker: "Encuesta: 『Cuaderno/Excel』 / 『Sistema』",
          },
          {
            label: "Story 2",
            text: "Si está en tres lugares, no está en ninguno.",
            sticker: "Texto + screencast",
          },
          {
            label: "Story 3",
            text: "Venta, compra, stock y caja en un solo movimiento.",
            sticker: "Enlace:『Probar gratis』",
          },
        ],
        cta: "Responder『SISTEMA』para demo.",
      },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* 2. HISTORIAS PARA VENDER MÁS                                       */
/* ------------------------------------------------------------------ */

const SALES_STORIES: StorySequence[] = [
  {
    title: "Demo en 30 segundos",
    platforms: ["Instagram", "TikTok", "Facebook"],
    goal: "Mostrar producto real sin pedir cita",
    scenes: [
      {
        label: "Story 1",
        text: "Esto es Socius en 30 segundos.",
        sticker: "Grabación de pantalla: POS → venta → stock → caja",
      },
      {
        label: "Story 2",
        text: "Cobras en USD, Bs y USDT. El stock baja solo. La caja cuadra.",
        sticker: "Texto + flechas",
      },
      {
        label: "Story 3",
        text: "14 días gratis, sin tarjeta. Probalo hoy.",
        sticker: "Enlace:『Crear cuenta』",
      },
    ],
    cta: "Link a registro.",
  },
  {
    title: "Antes y después de un cliente",
    platforms: ["Instagram", "Facebook"],
    goal: "Prueba social",
    scenes: [
      {
        label: "Story 1",
        text: "Antes: cuaderno, Excel y『¿cuánto me deben?』.",
        sticker: "Foto del cuaderno",
      },
      {
        label: "Story 2",
        text: "Después: cartera, stock y caja en una sola pantalla.",
        sticker: "Captura de Socius (difuminar datos)",
      },
      {
        label: "Story 3",
        text: "Esto hizo [negocio] en su primera semana.",
        sticker: "Cita + sticker de enlace",
      },
    ],
    cta: "Responder『CASO』para ver el detalle.",
  },
  {
    title: "Objeción:『es muy caro』",
    platforms: ["Instagram", "TikTok"],
    goal: "Romper objeción de precio",
    scenes: [
      {
        label: "Story 1",
        text: "『Es muy caro』. ¿Comparado con qué?",
        sticker: "Texto grande",
      },
      {
        label: "Story 2",
        text: "Un descuadre de caja al mes puede costar más que el plan.",
        sticker: "Cálculo simple en pantalla",
      },
      {
        label: "Story 3",
        text: "Desde USD 7,99 al mes. 14 días gratis para probarlo.",
        sticker: "Enlace:『Ver planes』",
      },
    ],
    cta: "Link a planes.",
  },
  {
    title: "Objeción:『ya tengo Excel』",
    platforms: ["Instagram", "Facebook"],
    goal: "Romper objeción de herramienta",
    scenes: [
      {
        label: "Story 1",
        text: "『Ya tengo Excel』. Perfecto: ¿te avisa cuando falta stock?",
        sticker: "Encuesta: 『Sí』 / 『No』",
      },
      {
        label: "Story 2",
        text: "Excel no cobra, no cuadra caja ni convierte pedidos en ventas.",
        sticker: "Lista de 3 puntos",
      },
      {
        label: "Story 3",
        text: "Socius sí. Y no tienes que ser experto.",
        sticker: "Enlace:『Probar gratis』",
      },
    ],
    cta: "Responder『EXCEL』para demo.",
  },
  {
    title: "Prueba sin tarjeta",
    platforms: ["Instagram", "TikTok", "Facebook"],
    goal: "Bajar fricción de registro",
    scenes: [
      {
        label: "Story 1",
        text: "14 días. Sin tarjeta. Sin contrato.",
        sticker: "Texto grande + contador",
      },
      {
        label: "Story 2",
        text: "Creas la cuenta, cargas un producto y ya estás vendiendo.",
        sticker: "Screencast de 10 s",
      },
      {
        label: "Story 3",
        text: "Empezá hoy. Si no te sirve, no pagas nada.",
        sticker: "Enlace:『Crear cuenta gratis』",
      },
    ],
    cta: "Link a registro.",
  },
  {
    title: "Cómo se paga la suscripción",
    platforms: ["Instagram", "Facebook"],
    goal: "Quitar objeción de pago",
    scenes: [
      {
        label: "Story 1",
        text: "¿Cómo pagas Socius? Como te sea fácil.",
        sticker: "Texto",
      },
      {
        label: "Story 2",
        text: "Transferencia, Pago Móvil, PayPal o Binance. Sin tarjeta guardada.",
        sticker: "Logos de métodos",
      },
      {
        label: "Story 3",
        text: "El cobro no es automático. Tú decides cuándo pagar.",
        sticker: "Enlace:『Ver planes』",
      },
    ],
    cta: "Link a planes.",
  },
  {
    title: "Cupo de onboarding",
    platforms: ["Instagram", "Facebook"],
    goal: "Urgencia real (sin inventar)",
    scenes: [
      {
        label: "Story 1",
        text: "Esta semana acompañamos a 5 negocios en su migración.",
        sticker: "Texto + contador 5/5",
      },
      {
        label: "Story 2",
        text: "Cargamos catálogo, clientes y proveedores contigo.",
        sticker: "Checklist",
      },
      {
        label: "Story 3",
        text: "Quedan 2 cupos. Escríbenos『MIGRAR』.",
        sticker: "Sticker de mensaje",
      },
    ],
    cta: "DM『MIGRAR』.",
  },
  {
    title: "Testimonio / captura de reseña",
    platforms: ["Instagram", "Facebook"],
    goal: "Prueba social",
    scenes: [
      {
        label: "Story 1",
        text: "『Por fin sé cuánto me deben』. — cliente de Socius.",
        sticker: "Cita + foto del negocio",
      },
      {
        label: "Story 2",
        text: "Así lo resolvió: cartera con estado de cuenta y antigüedad.",
        sticker: "Screencast",
      },
      {
        label: "Story 3",
        text: "Tu negocio puede ser el próximo.",
        sticker: "Enlace:『Probar gratis』",
      },
    ],
    cta: "Link a registro.",
  },
  {
    title: "Encuesta『¿qué te duele más?』",
    platforms: ["Instagram", "TikTok"],
    goal: "Investigación de audiencia + segmentación",
    scenes: [
      {
        label: "Story 1",
        text: "¿Qué te duele más en tu negocio?",
        sticker: "Encuesta: 『Caja』 / 『Inventario』 / 『Fiado』 / 『Pedidos』",
      },
      {
        label: "Story 2",
        text: "Si votaste [opción ganadora], este video es para ti.",
        sticker: "Enlace al reel del dolor",
      },
      {
        label: "Story 3",
        text: "Te muestro cómo lo resuelve Socius.",
        sticker: "Enlace:『Ver demo』",
      },
    ],
    cta: "DM con la palabra del dolor.",
  },
  {
    title: "Q&A: preguntas frecuentes",
    platforms: ["Instagram", "Facebook"],
    goal: "Resolver dudas y cerrar",
    scenes: [
      {
        label: "Story 1",
        text: "Preguntas de la semana 👇",
        sticker: "Caja de preguntas",
      },
      {
        label: "Story 2",
        text: "『¿Sirve para varias sucursales?』 Sí, cada una con su caja y stock.",
        sticker: "Respuesta + screencast",
      },
      {
        label: "Story 3",
        text: "『¿Y si no sé de sistemas?』 Te acompañamos en la carga inicial.",
        sticker: "Enlace:『Hablar con alguien』",
      },
    ],
    cta: "DM para una llamada.",
  },
  {
    title: "Cierre de mes: ordena antes del próximo",
    platforms: ["Instagram", "Facebook"],
    goal: "Urgencia temporal",
    scenes: [
      {
        label: "Story 1",
        text: "Se acaba el mes. ¿Vas a cerrar con el mismo descuadre?",
        sticker: "Texto + calendario",
      },
      {
        label: "Story 2",
        text: "Empieza el próximo con caja, stock y cartera ordenados.",
        sticker: "Checklist: caja / stock / cartera",
      },
      {
        label: "Story 3",
        text: "14 días gratis para arrancar bien.",
        sticker: "Enlace:『Crear cuenta』",
      },
    ],
    cta: "Link a registro.",
  },
  {
    title: "Recordatorio con valor (no solo CTA)",
    platforms: ["Instagram", "TikTok"],
    goal: "Top of mind",
    scenes: [
      {
        label: "Story 1",
        text: "Tip: guarda la tasa del día en cada venta.",
        sticker: "Texto + ejemplo",
      },
      {
        label: "Story 2",
        text: "Así, cuando cierras, el número ya está.",
        sticker: "Screencast del comprobante",
      },
      {
        label: "Story 3",
        text: "Si no lo estás haciendo, Socius lo hace por ti.",
        sticker: "Enlace:『Probar gratis』",
      },
    ],
    cta: "Link a registro.",
  },
];

/* ------------------------------------------------------------------ */
/* 3. CALENDARIO Y PRODUCCIÓN                                         */
/* ------------------------------------------------------------------ */

const CALENDAR: { day: string; format: string; theme: string; pain: string }[] = [
  { day: "Lunes", format: "Reel", theme: "Dolor de la semana", pain: "Caja que no cuadra" },
  { day: "Martes", format: "Carrusel", theme: "Educar", pain: "7 razones del inventario" },
  { day: "Miércoles", format: "Historias", theme: "Encuesta + demo", pain: "¿Cuánto te deben?" },
  { day: "Jueves", format: "Reel", theme: "Antes / después", pain: "Del cuaderno al sistema" },
  { day: "Viernes", format: "Carrusel", theme: "Objeción", pain: "Excel vs. Socius" },
  { day: "Sábado", format: "Historias", theme: "Prueba social", pain: "Testimonio de cliente" },
  { day: "Domingo", format: "Post", theme: "Recordatorio", pain: "Prueba 14 días sin tarjeta" },
];

const PLATFORM_NOTES: { platform: Platform; icon: LucideIcon; notes: string[] }[] = [
  {
    platform: "Instagram",
    icon: Instagram,
    notes: [
      "Reels de 20-30 s, vertical 9:16, subtítulos quemados.",
      "Carruseles de 7-10 slides: portada con dolor, cierre con CTA.",
      "Historias con encuesta + screencast + enlace.",
      "Publica el reel y compártelo a historias el mismo día.",
    ],
  },
  {
    platform: "TikTok",
    icon: Music2,
    notes: [
      "Gancho en los primeros 2 segundos; sin intro.",
      "Formato POV, sketch o antes/después.",
      "Texto en pantalla grande y audio trending.",
      "CTA suave:『link en bio』o comentario con palabra clave.",
    ],
  },
  {
    platform: "Facebook",
    icon: Facebook,
    notes: [
      "Reels y carruseles funcionan bien en grupos de comerciantes.",
      "Textos más largos: explica el dolor y la solución.",
      "Comparte en grupos locales de bodegueros y emprendedores.",
      "Responde comentarios con el enlace a registro.",
    ],
  },
];

const HASHTAGS = [
  "#Socius",
  "#ERP",
  "#POS",
  "#Inventario",
  "#ControlDeCaja",
  "#CuentasPorCobrar",
  "#CuentasPorPagar",
  "#PagoMovil",
  "#USDT",
  "#Bodega",
  "#Abastos",
  "#Ferreteria",
  "#Barberia",
  "#Pymes",
  "#Venezuela",
  "#Emprendimiento",
];

/* ------------------------------------------------------------------ */
/* SERIALIZERS (para el botón «copiar»)                               */
/* ------------------------------------------------------------------ */

const serializeReel = (r: ReelScript): string =>
  [
    r.title,
    `Plataformas: ${r.platforms.join(", ")} · ${r.duration} · ${r.format}`,
    "",
    `HOOK (0-3 s): ${r.hook}`,
    "DESARROLLO:",
    ...r.beats.map((b, i) => `  ${i + 1}. ${b}`),
    "TEXTO EN PANTALLA:",
    ...r.onScreen.map((t) => `  · ${t}`),
    "PLANOS:",
    ...r.shots.map((t) => `  · ${t}`),
    `AUDIO: ${r.audio}`,
    `CTA: ${r.cta}`,
    "",
    "CAPTION:",
    r.caption,
    "",
    r.hashtags,
  ].join("\n");

const serializeCarousel = (c: CarouselScript): string =>
  [
    c.title,
    `Plataformas: ${c.platforms.join(", ")}`,
    "",
    ...c.slides.map((s, i) => `Slide ${i + 1}: ${s.title}\n  ${s.body}`),
    "",
    "CAPTION:",
    c.caption,
    `CTA: ${c.cta}`,
    "",
    c.hashtags,
  ].join("\n");

const serializeStory = (s: StorySequence): string =>
  [
    s.title,
    `Plataformas: ${s.platforms.join(", ")} · Objetivo: ${s.goal}`,
    "",
    ...s.scenes.map((sc) => `${sc.label}: ${sc.text}${sc.sticker ? `\n  [${sc.sticker}]` : ""}`),
    "",
    `CTA: ${s.cta}`,
  ].join("\n");

/* ------------------------------------------------------------------ */
/* UI                                                                 */
/* ------------------------------------------------------------------ */

const PLATFORM_STYLES: Record<Platform, string> = {
  Instagram: "border-primary/30 bg-primary/[0.07] text-primary",
  TikTok: "border-secondary/25 bg-secondary/[0.06] text-secondary",
  Facebook: "border-info/30 bg-info/[0.07] text-info",
};

function PlatformBadges({ platforms }: { platforms: Platform[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {platforms.map((p) => (
        <span
          key={p}
          className={`rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.06em] ${PLATFORM_STYLES[p]}`}
        >
          {p}
        </span>
      ))}
    </span>
  );
}

function CopyButton({ text, label = "Copiar guion" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button
      type="button"
      onClick={onCopy}
      className="inline-flex items-center gap-1.5 rounded-[4px] border border-base-300 px-2.5 py-1.5 text-[11px] font-medium text-base-content/70 transition-colors hover:border-secondary/40 hover:text-base-content"
    >
      {copied ? <Check size={12} className="text-success" /> : <Copy size={12} />}
      {copied ? "Copiado" : label}
    </button>
  );
}

function SectionTitle({
  id,
  eyebrow,
  title,
  description,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div id={id} className="scroll-mt-24">
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary">
        {eyebrow}
      </p>
      <h2 className="mt-2 font-display text-2xl font-semibold tracking-[-0.01em] text-secondary sm:text-3xl">
        {title}
      </h2>
      <p className="mt-2 max-w-3xl text-[14px] leading-relaxed text-base-content/65">
        {description}
      </p>
    </div>
  );
}

function ReelCard({ reel }: { reel: ReelScript }) {
  return (
    <div className="rounded-[6px] border border-base-300 bg-base-100 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <PlayCircle size={15} className="text-primary" aria-hidden />
            <h4 className="text-[14px] font-semibold text-base-content">{reel.title}</h4>
          </div>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.06em] text-base-content/50">
            {reel.duration} · {reel.format}
          </p>
        </div>
        <PlatformBadges platforms={reel.platforms} />
      </div>

      <div className="mt-3 space-y-3 text-[13px] leading-relaxed">
        <div className="rounded-[4px] border border-primary/25 bg-primary/[0.05] px-3 py-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">Hook (0-3 s)</p>
          <p className="mt-1 text-base-content/85">{reel.hook}</p>
        </div>
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-base-content/45">Desarrollo</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-base-content/75">
            {reel.beats.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ol>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-base-content/45">Texto en pantalla</p>
            <ul className="mt-1 space-y-0.5 text-base-content/70">
              {reel.onScreen.map((t, i) => (
                <li key={i}>· {t}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-base-content/45">Planos</p>
            <ul className="mt-1 space-y-0.5 text-base-content/70">
              {reel.shots.map((t, i) => (
                <li key={i}>· {t}</li>
              ))}
            </ul>
          </div>
        </div>
        <p className="text-base-content/70">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-base-content/45">Audio: </span>
          {reel.audio}
        </p>
        <p className="text-base-content/80">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-base-content/45">CTA: </span>
          {reel.cta}
        </p>
        <div className="rounded-[4px] border border-dashed border-base-300 px-3 py-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-base-content/45">Caption</p>
          <p className="mt-1 text-base-content/75">{reel.caption}</p>
          <p className="mt-1 text-[12px] text-secondary">{reel.hashtags}</p>
        </div>
      </div>

      <div className="mt-3 flex justify-end">
        <CopyButton text={serializeReel(reel)} />
      </div>
    </div>
  );
}

function CarouselCard({ carousel }: { carousel: CarouselScript }) {
  return (
    <div className="rounded-[6px] border border-base-300 bg-base-100 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers size={15} className="text-primary" aria-hidden />
          <h4 className="text-[14px] font-semibold text-base-content">{carousel.title}</h4>
        </div>
        <PlatformBadges platforms={carousel.platforms} />
      </div>

      <ol className="mt-3 space-y-2">
        {carousel.slides.map((s, i) => (
          <li key={i} className="flex gap-2 rounded-[4px] border border-base-300 px-3 py-2">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] bg-secondary font-mono text-[10px] font-semibold text-secondary-content">
              {i + 1}
            </span>
            <span>
              <span className="block text-[13px] font-semibold text-base-content">{s.title}</span>
              <span className="block text-[12px] leading-relaxed text-base-content/65">{s.body}</span>
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-3 rounded-[4px] border border-dashed border-base-300 px-3 py-2 text-[13px]">
        <p className="text-base-content/75">{carousel.caption}</p>
        <p className="mt-1 text-base-content/70">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-base-content/45">CTA: </span>
          {carousel.cta}
        </p>
        <p className="mt-1 text-[12px] text-secondary">{carousel.hashtags}</p>
      </div>

      <div className="mt-3 flex justify-end">
        <CopyButton text={serializeCarousel(carousel)} />
      </div>
    </div>
  );
}

function StoryCard({ story }: { story: StorySequence }) {
  return (
    <div className="rounded-[6px] border border-base-300 bg-base-100 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Smartphone size={15} className="text-primary" aria-hidden />
            <h4 className="text-[14px] font-semibold text-base-content">{story.title}</h4>
          </div>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.06em] text-base-content/50">
            Objetivo: {story.goal}
          </p>
        </div>
        <PlatformBadges platforms={story.platforms} />
      </div>

      <ol className="mt-3 space-y-2">
        {story.scenes.map((scene, i) => (
          <li key={i} className="rounded-[4px] border border-base-300 px-3 py-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-secondary">
              {scene.label}
            </p>
            <p className="mt-1 text-[13px] text-base-content/80">{scene.text}</p>
            {scene.sticker ? (
              <p className="mt-1 text-[12px] text-primary">[{scene.sticker}]</p>
            ) : null}
          </li>
        ))}
      </ol>

      <p className="mt-3 text-[13px] text-base-content/75">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-base-content/45">CTA: </span>
        {story.cta}
      </p>

      <div className="mt-3 flex justify-end">
        <CopyButton text={serializeStory(story)} />
      </div>
    </div>
  );
}

type FormatTab = "reels" | "carousels" | "stories";

export default function MarketingInfoPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Todos");
  const [openPain, setOpenPain] = useState<string | null>("caja");
  const [tabs, setTabs] = useState<Record<string, FormatTab>>({});

  const categories = useMemo(
    () => ["Todos", ...Array.from(new Set(PAINS.map((p) => p.category)))],
    [],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PAINS.filter((p) => {
      const matchCategory = category === "Todos" || p.category === category;
      if (!matchCategory) return false;
      if (!q) return true;
      return [p.title, p.pain, p.solution, p.category, p.angle]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [query, category]);

  const stats = useMemo(() => {
    const reels = PAINS.reduce((n, p) => n + p.reels.length, 0);
    const carousels = PAINS.reduce((n, p) => n + p.carousels.length, 0);
    const stories =
      PAINS.reduce((n, p) => n + p.stories.length, 0) + SALES_STORIES.length;
    return { reels, carousels, stories };
  }, []);

  const getTab = (id: string): FormatTab => tabs[id] ?? "reels";
  const setTab = (id: string, tab: FormatTab) =>
    setTabs((current) => ({ ...current, [id]: tab }));

  const openKit = (id: string) => {
    setOpenPain(id);
    requestAnimationFrame(() => {
      document.getElementById(`kit-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <div className="min-h-screen bg-base-200 font-sans text-base-content antialiased">
      {/* ============ NAV ============ */}
      <header className="sticky top-0 z-30 border-b border-base-300 bg-base-100/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <a href="#top" className="flex items-baseline gap-2">
            <span className="font-display text-lg font-semibold text-secondary">Socius</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-base-content/50">
              Playbook de redes
            </span>
          </a>
          <nav className="hidden items-center gap-5 text-[12px] text-base-content/70 lg:flex">
            <a href="#dolores" className="hover:text-base-content">Dolores</a>
            <a href="#kit" className="hover:text-base-content">Guiones</a>
            <a href="#historias" className="hover:text-base-content">Historias que venden</a>
            <a href="#calendario" className="hover:text-base-content">Calendario</a>
          </nav>
          <a
            href="/"
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-base-300 px-3 py-1.5 text-[12px] font-medium text-base-content/70 transition-colors hover:border-secondary/40 hover:text-base-content"
          >
            Ir al sitio <ArrowRight size={12} />
          </a>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-7xl px-4 pb-24 sm:px-6">
        {/* ============ HERO ============ */}
        <section className="pt-10">
          <div className="rounded-[6px] border border-base-300 bg-base-100 p-6 sm:p-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/[0.06] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              <Sparkles size={13} /> Guía interna de contenido
            </div>
            <h1 className="mt-4 max-w-3xl font-display text-3xl font-semibold leading-[1.12] tracking-[-0.02em] text-secondary sm:text-4xl">
              Los dolores del comercio y el contenido que los vende
            </h1>
            <p className="mt-3 max-w-3xl text-[14px] leading-relaxed text-base-content/65">
              Una guía lista para producir: cada dolor del negocio con sus guiones de
              reel, carruseles e historias para Instagram, TikTok y Facebook. Todo
              apunta a funciones que Socius ya tiene: caja multimoneda, Kardex,
              cuentas por cobrar y pagar, POS, sucursales y pedidos.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Dolores", value: PAINS.length, icon: AlertTriangle },
                { label: "Guiones de reel", value: stats.reels, icon: Film },
                { label: "Carruseles", value: stats.carousels, icon: Layers },
                { label: "Historias", value: stats.stories, icon: MessageSquare },
              ].map(({ label, value, icon: Icon }) => (
                <div key={label} className="rounded-[4px] border border-base-300 bg-base-200/60 px-3 py-2.5">
                  <Icon size={14} className="text-primary" aria-hidden />
                  <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-secondary">{value}</p>
                  <p className="text-[11px] text-base-content/55">{label}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap gap-2 text-[12px] text-base-content/60">
              <span className="inline-flex items-center gap-1.5">
                <Check size={13} className="text-success" /> Basado en funciones reales
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check size={13} className="text-success" /> Guiones listos para grabar
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check size={13} className="text-success" /> Botón para copiar cada guion
              </span>
            </div>
          </div>
        </section>

        {/* ============ LISTA DE DOLORES ============ */}
        <section className="mt-12">
          <SectionTitle
            id="dolores"
            eyebrow="1. Diagnóstico"
            title="La lista de dolores"
            description="Cada tarjeta resume el dolor, lo que cuesta y cómo lo resuelve Socius. Desde acá saltás al guion de contenido de ese dolor."
          />

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-xs">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-base-content/40" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar dolor, función o ángulo…"
                className="h-10 w-full rounded-[4px] border border-base-300 bg-base-100 pl-9 pr-3 text-[13px] text-base-content placeholder:text-base-content/40 focus:border-secondary/50 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={`rounded-[4px] border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                    category === c
                      ? "border-secondary bg-secondary text-secondary-content"
                      : "border-base-300 bg-base-100 text-base-content/65 hover:border-secondary/40"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {filtered.map((pain) => {
              const Icon = pain.icon;
              return (
                <article
                  key={pain.id}
                  className="flex flex-col rounded-[6px] border border-base-300 bg-base-100 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-secondary/[0.08] text-secondary">
                        <Icon size={16} aria-hidden />
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-base-content/50">
                        {pain.category}
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.06em] ${
                        pain.severity === "Alto"
                          ? "bg-error/10 text-error"
                          : "bg-warning/15 text-warning"
                      }`}
                    >
                      Dolor {pain.severity.toLowerCase()}
                    </span>
                  </div>

                  <h3 className="mt-2.5 text-[15px] font-semibold leading-snug text-base-content">
                    {pain.title}
                  </h3>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-base-content/65">
                    {pain.pain}
                  </p>

                  <div className="mt-3 rounded-[4px] border border-base-300 bg-base-200/50 px-3 py-2">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-base-content/45">
                      Lo que cuesta
                    </p>
                    <p className="mt-1 text-[12px] leading-relaxed text-base-content/70">
                      {pain.cost}
                    </p>
                  </div>

                  <div className="mt-3">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-success">
                      Cómo lo resuelve Socius
                    </p>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-base-content/75">
                      {pain.solution}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {pain.features.map((f) => (
                        <span
                          key={f}
                          className="rounded-full border border-base-300 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.04em] text-base-content/55"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-3 border-t border-base-300 pt-2.5">
                    <p className="text-[12px] leading-relaxed text-base-content/60">
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
                        Ángulo:{" "}
                      </span>
                      {pain.angle}
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openKit(pain.id)}
                      className="inline-flex items-center gap-1.5 rounded-[4px] bg-primary px-3 py-1.5 text-[12px] font-semibold text-primary-content transition-colors hover:bg-primary/90"
                    >
                      Ver guiones <ArrowRight size={12} />
                    </button>
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-base-content/45">
                      {pain.reels.length} reel · {pain.carousels.length} carrusel ·{" "}
                      {pain.stories.length} historia
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <p className="mt-6 rounded-[6px] border border-dashed border-base-300 bg-base-100 px-4 py-6 text-center text-[13px] text-base-content/55">
              No hay dolores que coincidan con「{query}」en {category}. Probá otra búsqueda.
            </p>
          ) : null}
        </section>

        {/* ============ KITS DE CONTENIDO ============ */}
        <section className="mt-14">
          <SectionTitle
            id="kit"
            eyebrow="2. Producción"
            title="Guiones por dolor"
            description="Elegí un dolor y tenés tres pestañas: reels, carruseles e historias. Cada guion trae hook, desarrollo, texto en pantalla, planos, audio, CTA y caption. Copiá y grabá."
          />

          <div className="mt-5 space-y-3">
            {PAINS.map((pain) => {
              const Icon = pain.icon;
              const open = openPain === pain.id;
              const tab = getTab(pain.id);
              return (
                <div
                  key={pain.id}
                  id={`kit-${pain.id}`}
                  className="scroll-mt-24 overflow-hidden rounded-[6px] border border-base-300 bg-base-100"
                >
                  <button
                    type="button"
                    onClick={() => setOpenPain(open ? null : pain.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-base-200/50"
                    aria-expanded={open}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-secondary/[0.08] text-secondary">
                      <Icon size={16} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-semibold text-base-content">{pain.title}</span>
                        <span className="rounded-full border border-base-300 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em] text-base-content/45">
                          {pain.category}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[12px] text-base-content/55">
                        {pain.reels.length} reel · {pain.carousels.length} carrusel ·{" "}
                        {pain.stories.length} historia
                      </span>
                    </span>
                    {open ? (
                      <ChevronUp size={16} className="shrink-0 text-base-content/40" />
                    ) : (
                      <ChevronDown size={16} className="shrink-0 text-base-content/40" />
                    )}
                  </button>

                  {open ? (
                    <div className="border-t border-base-300 px-4 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { key: "reels", label: `Reels (${pain.reels.length})`, icon: Film },
                            { key: "carousels", label: `Carruseles (${pain.carousels.length})`, icon: Layers },
                            { key: "stories", label: `Historias (${pain.stories.length})`, icon: Smartphone },
                          ] as const
                        ).map(({ key, label, icon: TabIcon }) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setTab(pain.id, key)}
                            className={`inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                              tab === key
                                ? "border-secondary bg-secondary text-secondary-content"
                                : "border-base-300 text-base-content/65 hover:border-secondary/40"
                            }`}
                          >
                            <TabIcon size={12} /> {label}
                          </button>
                        ))}
                      </div>

                      <div className="mt-3 space-y-3">
                        {tab === "reels"
                          ? pain.reels.map((reel) => <ReelCard key={reel.title} reel={reel} />)
                          : null}
                        {tab === "carousels"
                          ? pain.carousels.map((carousel) => (
                              <CarouselCard key={carousel.title} carousel={carousel} />
                            ))
                          : null}
                        {tab === "stories"
                          ? pain.stories.map((story) => <StoryCard key={story.title} story={story} />)
                          : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        {/* ============ HISTORIAS QUE VENDEN ============ */}
        <section className="mt-14">
          <SectionTitle
            id="historias"
            eyebrow="3. Venta"
            title="Historias para vender más"
            description="Secuencias de historias que no solo muestran el producto: bajan objeciones, dan prueba social y llevan al registro. Usalas entre los contenidos de dolor."
          />

          <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {SALES_STORIES.map((story) => (
              <StoryCard key={story.title} story={story} />
            ))}
          </div>
        </section>

        {/* ============ CALENDARIO ============ */}
        <section className="mt-14">
          <SectionTitle
            id="calendario"
            eyebrow="4. Cadencia"
            title="Calendario de una semana"
            description="Un ejemplo de rotación: dolor, educación, historia, antes/después y prueba social. Reutilizá el mismo guion en las tres plataformas cambiando el formato."
          />

          <div className="mt-5 overflow-hidden rounded-[6px] border border-base-300 bg-base-100">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left">
                <thead>
                  <tr className="h-9 border-b border-base-300 font-mono text-[11px] uppercase tracking-[0.07em] text-base-content/55">
                    <th className="px-4 font-medium">Día</th>
                    <th className="px-4 font-medium">Formato</th>
                    <th className="px-4 font-medium">Tema</th>
                    <th className="px-4 font-medium">Dolor / foco</th>
                  </tr>
                </thead>
                <tbody>
                  {CALENDAR.map((row) => (
                    <tr key={row.day} className="border-b border-base-300/70 text-[13px] last:border-b-0">
                      <td className="px-4 py-2.5 font-semibold">{row.day}</td>
                      <td className="px-4 py-2.5 text-base-content/70">{row.format}</td>
                      <td className="px-4 py-2.5 text-base-content/70">{row.theme}</td>
                      <td className="px-4 py-2.5 text-base-content/70">{row.pain}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {PLATFORM_NOTES.map(({ platform, icon: Icon, notes }) => (
              <div key={platform} className="rounded-[6px] border border-base-300 bg-base-100 p-4">
                <div className="flex items-center gap-2">
                  <Icon size={16} className="text-primary" aria-hidden />
                  <h3 className="text-[13px] font-semibold text-base-content">{platform}</h3>
                </div>
                <ul className="mt-2 space-y-1.5 text-[12px] leading-relaxed text-base-content/70">
                  {notes.map((n) => (
                    <li key={n} className="flex gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/60" />
                      {n}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-[6px] border border-base-300 bg-base-100 p-4">
            <div className="flex items-center gap-2">
              <Hash size={15} className="text-primary" aria-hidden />
              <h3 className="text-[13px] font-semibold text-base-content">Banco de hashtags</h3>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {HASHTAGS.map((h) => (
                <span
                  key={h}
                  className="rounded-full border border-base-300 px-2 py-0.5 font-mono text-[10px] text-base-content/60"
                >
                  {h}
                </span>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-base-content/50">
              Mezclá 5-8 por publicación: 1 de marca, 2 de categoría y 3 locales.
            </p>
          </div>
        </section>

        {/* ============ CIERRE ============ */}
        <section className="mt-14 rounded-[6px] border border-base-300 bg-secondary p-6 text-secondary-content sm:p-8">
          <div className="flex items-start gap-3">
            <Lightbulb size={22} className="mt-0.5 shrink-0 text-primary" aria-hidden />
            <div>
              <h2 className="font-display text-xl font-semibold">Regla de oro</h2>
              <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-secondary-content/80">
                Un contenido = un dolor = una función real. Si el guion no nombra el
                dolor en los primeros 3 segundos, no vende. Si promete algo que Socius
                no hace, quema la marca. Grabá con datos reales, difuminá lo sensible y
                cerrá siempre con una acción concreta.
              </p>
            </div>
          </div>
        </section>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-base-300 pt-5 text-[12px] text-base-content/50">
          <span className="inline-flex items-center gap-1.5">
            <Star size={13} className="text-primary" /> Socius · Playbook de redes
          </span>
          <span>Guía interna · Contenido en español neutro · Funciones verificadas en el producto.</span>
        </footer>
      </main>
    </div>
  );
}
