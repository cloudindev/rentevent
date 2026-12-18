import type { HelpArea } from "../types";

export const area: HelpArea = {
  slug: "finanzas",
  title: "Finanzas",
  summary: "Factura tus pedidos, registra cobros y gastos, concilia el banco y controla la caja y el margen por proyecto.",
  overview: [
    "El grupo Finanzas de la barra lateral reúne cuatro secciones: Dashboard (la foto financiera del momento), Ventas (facturas, anticipos, rectificativas y cobros), Gastos (facturas de proveedor, gastos y tickets) y Tesorería (cuentas bancarias, movimientos, conciliación y previsión de caja).",
    "Las facturas nacen normalmente de un pedido: se crean como borrador con las líneas facturables del pedido, las revisas y las emites. Al emitir, la factura recibe el siguiente número de su serie, la fecha de hoy y una huella encadenada preparada para Verifactu. A partir de ahí ya no se puede modificar: cualquier corrección se hace con una rectificativa.",
    "Si quieres pedir el pago antes de facturar, genera una factura proforma desde el borrador: presupuesto → proforma → factura. La proforma lleva numeración propia (PF), fecha de emisión y vencimiento, no tiene validez fiscal y se convierte en factura al registrar el cobro. Ojo: la proforma no retrasa el IVA, que se devenga con el servicio; la factura hay que emitirla en plazo aunque no se haya cobrado, y el programa te avisa cuando se acerca.",
    "Los gastos que imputas a un proyecto, los subalquileres y las horas fichadas alimentan el margen por proyecto del Dashboard. Los cobros y pagos que registras pueden crear automáticamente su movimiento bancario conciliado en Tesorería, y al revés: desde un movimiento del extracto puedes asignar el cobro de una factura o el pago de una compra.",
    "Con los permisos estándar, todo el grupo Finanzas es exclusivo del Administrador.",
  ],
  concepts: [
    { term: "Borrador", definition: "Factura sin número todavía. Se puede editar y borrar sin romper la numeración." },
    { term: "Proforma", definition: "Solicitud de pago al cliente, sin validez fiscal, con numeración PF, fecha de emisión y vencimiento. Se convierte en factura al registrar el cobro o con Emitir factura." },
    { term: "Plazo legal de la factura", definition: "Con clientes empresa u organismo, antes del día 16 del mes siguiente al servicio; con particulares, en el momento del servicio. Un anticipo se factura al cobrarlo." },
    { term: "Criterio de caja", definition: "Régimen especial del IVA en el que el impuesto se ingresa al cobrar. Si tu empresa está acogida, actívalo en Configuración › Impuestos y series para que las facturas lleven la mención obligatoria." },
    { term: "Emitida", definition: "Factura con número y fecha asignados, pendiente de cobro. Ya no se puede modificar." },
    { term: "Vencida", definition: "Factura emitida que ha pasado su fecha de vencimiento sin cobrarse del todo. El cambio es automático." },
    { term: "Cobrada", definition: "Factura cuyo importe cobrado cubre el total." },
    { term: "Anulada", definition: "Factura anulada por una rectificativa emitida por el importe total." },
    { term: "Anticipo", definition: "Factura por un porcentaje del pedido. Se descuenta automáticamente en la factura final del mismo pedido." },
    { term: "Rectificativa", definition: "Factura de la serie R que corrige o anula una factura emitida, con importes en negativo." },
    { term: "Serie", definition: "Numeración correlativa por año. Por defecto, F para facturas, A para anticipos y R para rectificativas; puedes crear series propias y elegirlas en el borrador." },
    { term: "Huella", definition: "Código del registro Verifactu de cada factura emitida, encadenado con la huella de la factura anterior." },
    { term: "Conciliar", definition: "Vincular un movimiento bancario con el cobro de una factura, el pago de un gasto o una categoría." },
    { term: "Previsto", definition: "Movimiento con fecha futura que solo cuenta para la previsión de caja." },
  ],
  articles: [
    {
      slug: "dashboard-financiero",
      title: "Leer el Dashboard financiero",
      summary: "Entiende de un vistazo la facturación, los cobros pendientes, la caja prevista y la rentabilidad de cada proyecto.",
      path: "/app/finanzas",
      roles: "Administrador",
      steps: [
        {
          title: "Revisa los indicadores",
          text: "Arriba tienes **Facturado este mes** (base imponible, comparada con el mismo periodo del mes anterior), **Cobros pendientes**, **Vencido** y **Caja prevista a 30 días**.",
          tip: "Pulsa el texto bajo Cobros pendientes o Vencido para abrir Ventas filtrado por ese estado.",
        },
        {
          title: "Mira la facturación mensual",
          text: "El gráfico **Facturación mensual** muestra la base imponible de las facturas emitidas en los últimos 12 meses y el total del año en curso.",
        },
        {
          title: "Consulta la previsión de caja",
          text: "**Previsión de caja** dibuja el saldo de los próximos 30 días. Pulsa **Tesorería** para ver el detalle a 90 días.",
        },
        {
          title: "Analiza el margen por proyecto",
          text: "La tabla **Margen por proyecto** compara el **Ingreso** con los costes de **Material y servicios**, **Subalquiler**, **Gastos** y **Personal**, y calcula el **Margen** y el %.",
          tip: "Si un proyecto aún no está facturado, el ingreso es el del presupuesto aceptado y aparece marcado como pres. Los márgenes por debajo del 20 % se destacan.",
        },
        {
          title: "Abre un proyecto",
          text: "Pulsa el nombre de un proyecto para ir a su ficha.",
        },
      ],
      notes: ["Las columnas de costes y margen solo se muestran a los roles autorizados a ver márgenes (ver Permisos por campo en Configuración)."],
    },
    {
      slug: "facturar-pedido",
      title: "Crear una factura desde un pedido",
      summary: "Genera un borrador con las líneas facturables de un pedido, listo para revisar y emitir.",
      path: "/app/ventas",
      roles: "Administrador",
      steps: [
        {
          title: "Abre el diálogo de nueva factura",
          text: "En **Ventas** pulsa **Nueva factura**. Se abre en la pestaña **Desde un pedido**.",
          tip: "También puedes facturar desde la ficha del pedido con el botón **Facturar** del panel de presupuestos.",
        },
        {
          title: "Elige el pedido",
          text: "Selecciona el **Pedido** en la lista. Aparecen los pedidos en opción, confirmados, en curso o devueltos, con su número, título y cliente.",
        },
        {
          title: "Elige el tipo",
          text: "En **Tipo** deja **Factura final** para facturar el pedido completo.",
          tip: "Los anticipos ya emitidos de ese pedido se descuentan automáticamente en la factura final.",
        },
        {
          title: "Crea el borrador",
          text: "Pulsa **Crear borrador**. Se abrirá la factura en estado **Borrador** con las líneas del pedido.",
        },
        {
          title: "Revisa las líneas",
          text: "Comprueba conceptos, cantidades, precios, descuentos e IVA. Las líneas de texto, las incluidas en el precio y las de despiece de carpa no se facturan por separado.",
          tip: "Los artículos por día incluyen los días del evento en el concepto, y el descuento global del pedido se combina con el de cada línea.",
        },
      ],
    },
    {
      slug: "facturar-anticipo",
      title: "Facturar un anticipo",
      summary: "Cobra por adelantado un porcentaje del pedido y descuéntalo después en la factura final.",
      path: "/app/ventas",
      roles: "Administrador",
      steps: [
        {
          title: "Abre Nueva factura",
          text: "En **Ventas** pulsa **Nueva factura** y quédate en **Desde un pedido**.",
        },
        {
          title: "Elige el pedido y el tipo",
          text: "Selecciona el **Pedido** y en **Tipo** elige **Anticipo**.",
        },
        {
          title: "Indica el porcentaje",
          text: "Escribe el **Porcentaje** a facturar (por defecto 30). Se calcula sobre la base del pedido, respetando cada tipo de IVA.",
          tip: "Desde la ficha del pedido, el botón **Anticipo** crea directamente el borrador con el porcentaje de reserva de **Configuración › Plantillas** (30 % si no lo cambias).",
        },
        {
          title: "Crea y emite",
          text: "Pulsa **Crear borrador**, revísalo y emítelo. Los anticipos usan su propia serie (A) y se ven en la pestaña **Anticipos** de Ventas.",
        },
        {
          title: "Factura el resto",
          text: "Cuando hagas la **Factura final** del mismo pedido, se añadirán líneas que descuentan los anticipos emitidos.",
          tip: "Solo se descuentan los anticipos ya emitidos, no los que siguen en borrador.",
        },
      ],
    },
    {
      slug: "factura-en-blanco",
      title: "Crear y editar una factura en blanco",
      summary: "Factura conceptos que no salen de un pedido y edita cualquier borrador.",
      path: "/app/ventas",
      roles: "Administrador",
      steps: [
        {
          title: "Crea el borrador",
          text: "En **Ventas** pulsa **Nueva factura**, cambia a la pestaña **En blanco**, elige el **Cliente** (o **Elegir después**) y pulsa **Crear borrador**.",
        },
        {
          title: "Elige cliente y vencimiento",
          text: "En la tarjeta **Borrador** elige el **Cliente**; la lista indica cuáles no tienen NIF. Deja **Vencimiento** vacío para usar las condiciones de pago del cliente.",
          tip: "Si has creado series propias, aparece también **Serie**: elige con qué serie se numerará al emitir. Si no eliges ninguna se usa la predeterminada (F, A o R según el tipo).",
        },
        {
          title: "Añade las líneas",
          text: "Rellena **Concepto**, **Cant.**, **Precio**, **Dto. %** e **IVA** (21, 10, 4 o 0 %, además del tipo general que tengas en Tarifas). Usa **Añadir línea** para más y el icono de papelera para quitar una.",
        },
        {
          title: "Añade notas",
          text: "Escribe en **Notas en la factura** cualquier texto que deba aparecer impreso.",
        },
        {
          title: "Guarda",
          text: "Pulsa **Guardar borrador**. Mientras haya cambios sin guardar verás el aviso **Cambios sin guardar**.",
          tip: "Guarda antes de emitir: el botón Emitir usa la última versión guardada del borrador.",
        },
        {
          title: "Previsualiza o borra",
          text: "Pulsa **Vista previa** para ver el PDF del borrador, o **Borrar** si ya no lo necesitas. Al no tener número, borrarlo no deja huecos en la numeración.",
        },
      ],
    },
    {
      slug: "factura-proforma",
      title: "Pedir el pago con una factura proforma",
      summary: "Envía una proforma como solicitud de pago y conviértela en factura al cobrarla, dentro del plazo legal.",
      path: "/app/ventas",
      roles: "Administrador",
      intro: "El circuito es presupuesto → factura proforma → factura definitiva. La proforma no tiene validez fiscal: sirve para pedir el pago.",
      steps: [
        { title: "Crea el borrador", text: "Desde el pedido pulsa **Facturar** (o **Anticipo**), o crea una factura en **Ventas**. Revisa las líneas y guarda." },
        {
          title: "Genera la proforma",
          text: "Pulsa **Generar proforma**. Elige **Generar** para crearla sin enviarla o **Generar y enviar** para mandarla por correo y/o WhatsApp en el mismo paso.",
          tip: "Recibe el siguiente número de la serie PF (por ejemplo PF2026-0001), la fecha de hoy y el vencimiento según los días de pago del cliente, contados desde hoy.",
        },
        { title: "Si hay que cambiarla", text: "Una proforma ya no se edita tal cual. Pulsa **Más acciones › Modificar**: vuelve a ser un borrador y, al generarla de nuevo, lleva otro número PF. Envía la nueva al cliente." },
        {
          title: "Cuando pague",
          text: "Pulsa **Registrar cobro** e indica importe, fecha y cuenta. Se emite la factura definitiva (serie F, fecha de hoy, mismo vencimiento) y el cobro queda apuntado en ella.",
        },
        {
          title: "Si no paga a tiempo",
          text: "La ficha de la proforma muestra hasta qué día puedes emitir la factura. Llegado el plazo, pulsa **Emitir factura** aunque no se haya cobrado; el cobro lo registras después en la factura.",
          tip: "En Inicio y en la pestaña **Proformas** de Ventas verás las proformas que tienen que pasar a factura en los próximos 7 días.",
        },
      ],
      notes: [
        "Plazo legal: con clientes empresa u organismo (NIF que empieza por letra), antes del día 16 del mes siguiente al fin del servicio; con particulares, el mismo día del servicio. Un anticipo se factura cuando se cobra.",
        "La proforma no retrasa el IVA. Para ingresar el IVA solo de lo cobrado existe el régimen especial del criterio de caja; consúltalo con tu asesor.",
        "Si un cliente no paga, el IVA de la factura se puede recuperar con una rectificativa por crédito incobrable, pasados los plazos y tras reclamar la deuda.",
        "Una proforma se puede borrar: no tiene validez fiscal y no rompe la numeración de facturas.",
      ],
    },
    {
      slug: "emitir-factura",
      title: "Emitir una factura",
      summary: "Asigna número y fecha a un borrador y deja la factura lista para enviar y cobrar.",
      path: "/app/ventas",
      roles: "Administrador",
      steps: [
        {
          title: "Abre el borrador",
          text: "En **Ventas** pulsa el borrador (en la columna Número aparece como **Borrador**).",
        },
        {
          title: "Comprueba los requisitos",
          text: "La factura necesita cliente, al menos una línea y descripción en todas las líneas. Si el total es de 400 € o más, el cliente debe tener NIF.",
        },
        {
          title: "Emite",
          text: "Pulsa **Emitir factura** y, en el diálogo, **Emitir** (o **Emitir y enviar** para mandarla por correo y/o WhatsApp en el mismo paso). Se asigna el siguiente número de la serie del año (por ejemplo F2026-0001) y la fecha de hoy.",
          tip: "Una vez emitida no se puede modificar. Si hay un error, crea una rectificativa.",
        },
        {
          title: "Revisa el vencimiento",
          text: "Si no indicaste vencimiento, se calcula con los días de pago del cliente (30 días si no tiene).",
        },
        {
          title: "Consulta el registro Verifactu",
          text: "En la columna derecha, la tarjeta **Registro Verifactu** muestra el estado del envío, la **Huella** de la factura y la **Huella anterior** con la que se encadena.",
          tip: "Mientras la conexión con la Agencia Tributaria esté en modo simulado, el estado aparece como Simulado.",
        },
      ],
    },
    {
      slug: "registrar-cobro",
      title: "Registrar el cobro de una factura",
      summary: "Apunta cobros totales o parciales y, si quieres, crea el movimiento bancario conciliado.",
      path: "/app/ventas",
      roles: "Administrador",
      steps: [
        {
          title: "Abre la factura",
          text: "Abre una factura emitida con importe pendiente y pulsa **Registrar cobro**.",
        },
        {
          title: "Indica importe y fecha",
          text: "El diálogo muestra el **Pendiente**. Ajusta el **Importe** si es un cobro parcial y la **Fecha**.",
        },
        {
          title: "Elige la forma de pago",
          text: "Selecciona la **Forma de pago**: Transferencia, Tarjeta, Efectivo, Domiciliación, Bizum u Otro.",
        },
        {
          title: "Elige la cuenta",
          text: "En **Cuenta** elige la cuenta bancaria o **Sin cuenta (caja)**. Añade una **Referencia** si la tienes.",
        },
        {
          title: "Crea el movimiento conciliado",
          text: "Con una cuenta elegida, deja marcado **Crear el movimiento bancario conciliado** para que aparezca en Tesorería ya conciliado. Pulsa **Registrar**.",
          tip: "Si vas a importar el extracto del banco, desmarca la casilla y concilia el movimiento importado para no duplicarlo.",
        },
        {
          title: "Revisa el estado",
          text: "El cobro aparece en la tarjeta **Cobros**. Cuando lo cobrado cubre el total, la factura pasa a **Cobrada**.",
        },
      ],
      notes: [
        "Un cobro con importe negativo resta lo cobrado; úsalo para corregir un cobro apuntado por error.",
        "Si la factura ya está **Cobrada**, el botón Registrar cobro desaparece: pulsa **Más acciones** y elige **Corregir cobro**. El importe propuesto es lo cobrado en negativo; ajústalo y pulsa **Registrar**. La factura vuelve a tener importe pendiente.",
      ],
    },
    {
      slug: "enviar-y-descargar",
      title: "Enviar la factura y descargar PDF o XML",
      summary: "Manda la factura o la proforma por correo con el PDF adjunto o por WhatsApp con el enlace, o descárgala en PDF o en XML de factura electrónica.",
      path: "/app/ventas",
      roles: "Administrador",
      steps: [
        {
          title: "Abre la factura emitida",
          text: "Se pueden enviar las facturas emitidas y las proformas. En la cabecera tienes el botón **PDF** para verla en el navegador.",
        },
        {
          title: "Envía por correo y/o WhatsApp",
          text: "Pulsa **Enviar**. Marca **Correo electrónico**, **WhatsApp** o los dos: el correo y el móvil se rellenan desde la ficha del cliente. Escribe un **Mensaje** o déjalo vacío para usar el estándar, con número, importe y vencimiento. Pulsa **Enviar**.",
          tip: "Por correo va el PDF adjunto. Con WhatsApp se abre WhatsApp con el mensaje y un enlace al PDF ya escritos: lo envías tú desde tu número, sin coste. El envío queda registrado en la auditoría.",
        },
        {
          title: "Abre más acciones",
          text: "Pulsa el botón de tres puntos (**Más acciones**) para las descargas.",
        },
        {
          title: "Descarga el PDF",
          text: "Elige **Descargar PDF** para guardar el archivo.",
        },
        {
          title: "Descarga el XML",
          text: "Elige **Descargar XML (factura electrónica)** para obtener la factura en formato Facturae.",
        },
      ],
    },
    {
      slug: "rectificar-factura",
      title: "Rectificar una factura emitida",
      summary: "Corrige o anula una factura emitida con una rectificativa de la serie R.",
      path: "/app/ventas",
      roles: "Administrador",
      steps: [
        {
          title: "Abre la factura original",
          text: "Abre la factura emitida, pulsa **Más acciones** y elige **Rectificar**.",
          tip: "No aparece en rectificativas ni en facturas que ya tienen una rectificativa.",
        },
        {
          title: "Indica el motivo",
          text: "Escribe el **Motivo** (por ejemplo, error en el NIF o devolución parcial) y pulsa **Crear rectificativa**.",
        },
        {
          title: "Ajusta las líneas",
          text: "Se abre un borrador con todas las líneas de la original en negativo y una nota con la factura rectificada y el motivo. Ajusta las líneas si la corrección es parcial y pulsa **Guardar borrador**.",
        },
        {
          title: "Emite la rectificativa",
          text: "Pulsa **Emitir**. Recibe número de la serie R.",
          tip: "Si la rectificativa anula el importe total, la factura original pasa a **Anulada**.",
        },
        {
          title: "Sigue el vínculo",
          text: "En la columna derecha verás **Rectifica a** en la rectificativa y **Rectificada por** en la original, con enlaces entre ambas.",
        },
      ],
    },
    {
      slug: "series-de-facturacion",
      title: "Consultar las series de facturación",
      summary: "Comprueba qué series hay cada año y cuál será el siguiente número.",
      path: "/app/ventas?vista=series",
      roles: "Administrador",
      steps: [
        {
          title: "Abre la pestaña Series",
          text: "En **Ventas** pulsa la pestaña **Series**.",
        },
        {
          title: "Revisa la tabla",
          text: "Verás **Código**, **Nombre**, **Tipo**, **Año** y **Siguiente número** de cada serie.",
        },
        {
          title: "Entiende la numeración",
          text: "Cada empresa empieza con las series F (Facturas), A (Anticipos) y R (Rectificativas). La numeración es correlativa por año y empieza en 1.",
          tip: "Si no existe la serie del año en curso, se crea automáticamente al emitir la primera factura del año.",
        },
        {
          title: "Crea una serie",
          text: "Pulsa **Nueva serie**, rellena **Código** (mayúsculas y números, hasta 6), **Año**, **Nombre** y **Tipo**, y pulsa **Crear serie**.",
        },
        {
          title: "Usa la serie en una factura",
          text: "Abre un borrador del mismo tipo que la serie y elígela en **Serie**. Pulsa **Guardar borrador** y emite: el número sale de esa serie (por ejemplo B2026-0001).",
          tip: "Si emites en un año distinto al de la serie, se usa el mismo código en la serie del año de emisión, que se crea si no existe.",
        },
      ],
    },
    {
      slug: "buscar-y-exportar-ventas",
      title: "Buscar facturas y exportar el libro de emitidas",
      summary: "Filtra tus documentos de venta y descarga el libro registro en CSV.",
      path: "/app/ventas",
      roles: "Administrador",
      steps: [
        {
          title: "Elige la vista",
          text: "Usa las pestañas **Facturas**, **Anticipos** y **Rectificativas**.",
        },
        {
          title: "Filtra",
          text: "Busca por número, cliente o NIF y combina **Estado**, **Serie**, **Desde** y **Hasta**. Pulsa **Filtrar**, o **Limpiar** para quitar los filtros.",
        },
        {
          title: "Lee los totales",
          text: "Los indicadores muestran **Pendiente de cobro**, **Vencido**, **Borradores** y **Base en la vista**. Al pie de la tabla tienes la suma de base, total y pendiente.",
        },
        {
          title: "Exporta el libro",
          text: "Pulsa **Libro de emitidas** para descargar un CSV con fecha, número, tipo, NIF, cliente, desglose de IVA, total, si rectifica y la huella.",
          tip: "Usa las fechas Desde y Hasta del filtro para acotar el periodo; sin ellas se exporta el año en curso. El CSV usa punto y coma como separador.",
        },
      ],
    },
    {
      slug: "registrar-compra",
      title: "Registrar un gasto",
      summary: "Apunta facturas de proveedor, gastos y tickets e imputa su coste a un proyecto.",
      path: "/app/compras",
      roles: "Administrador",
      steps: [
        {
          title: "Abre el formulario",
          text: "En **Gastos** pulsa **Nuevo gasto**.",
        },
        {
          title: "Elige tipo y proveedor",
          text: "En **Tipo** elige **Factura**, **Simplificada (ticket)** o **Gasto sin factura**, y selecciona el **Proveedor** (o **Sin proveedor**).",
        },
        {
          title: "Describe el gasto",
          text: "Rellena **Concepto**, **Nº factura**, **Fecha**, **Vencimiento** y **Categoría**.",
        },
        {
          title: "Imputa a un proyecto",
          text: "Elige el **Proyecto** para que el coste cuente en su margen, o deja **Sin imputar**.",
        },
        {
          title: "Vincula un subalquiler",
          text: "Si es la factura de un subalquiler, elígelo en **Subalquiler**. Se rellenan proyecto, proveedor y categoría, y la base fija el coste real del subalquiler.",
        },
        {
          title: "Indica importes y guarda",
          text: "Escribe la **Base imponible**, elige el **Tipo de IVA** (la **Cuota de IVA** se calcula sola; con **Varios tipos** escribes la suma de las cuotas) y, si es la factura de un profesional, la **Retención IRPF**. Comprueba el **Total** y pulsa **Guardar**.",
        },
      ],
      notes: [
        "Usa el lápiz de cada fila para editar un gasto. Solo se pueden borrar los gastos pendientes, no los pagados.",
        "En un gasto pagado con un movimiento bancario conciliado no se puede cambiar el importe: primero pulsa **Deshacer conciliación** en ese movimiento en Tesorería (el gasto vuelve a pendiente), corrige el gasto y vuelve a pagarlo o conciliarlo.",
      ],
    },
    {
      slug: "leer-factura-de-gasto",
      title: "Rellenar un gasto desde la factura (lector de facturas)",
      summary: "Sube el PDF o una foto de la factura del proveedor y el gasto se rellena solo, con las comprobaciones hechas.",
      path: "/app/compras",
      roles: "Administrador",
      intro: "El lector usa inteligencia artificial para leer la factura y la comprueba antes de rellenar el formulario. Nada se guarda sin que lo revises.",
      steps: [
        {
          title: "Actívalo una vez",
          text: "El lector necesita la clave de IA de tu empresa. Si en **Nuevo gasto** ves **Activar**, un administrador debe conectarla en **Configuración** › **Inteligencia artificial** (ver «Conectar la clave de IA de la empresa»).",
        },
        { title: "Abre el formulario", text: "En **Gastos** pulsa **Nuevo gasto**." },
        {
          title: "Sube la factura",
          text: "Pulsa **Subir factura o foto** (o arrastra el archivo al recuadro). Vale un PDF o una foto JPG, PNG o WEBP de hasta 4 MB; desde el móvil puedes hacer la foto en ese momento.",
          tip: "Para las fotos: factura entera, plana, con buena luz y sin sombras. Las fotos grandes se reducen solas antes de enviarlas.",
        },
        {
          title: "Revisa lo que ha leído",
          text: "En unos segundos se rellenan el tipo, el proveedor, el número, las fechas, el concepto, la categoría y los importes. Encima verás las comprobaciones: en verde lo que cuadra, en ámbar lo que conviene revisar y en rojo lo que es un problema.",
        },
        {
          title: "Factura completa o simplificada",
          text: "El lector distingue la factura completa de la simplificada (ticket). Si una simplificada no lleva tu NIF o no desglosa el IVA, ese IVA no es deducible: queda marcado **IVA no deducible: súmalo a la base del gasto** para que el coste sea el total pagado.",
        },
        {
          title: "Proveedor",
          text: "Si el proveedor ya está en tus contactos (mismo NIF o mismo nombre), se elige solo. Si no, queda marcado **Crear el proveedor … al guardar**, con su NIF, razón social y dirección.",
        },
        { title: "Guarda", text: "Corrige lo que haga falta y pulsa **Guardar**. La factura original queda adjunta: en la lista de gastos, el clip junto al concepto la abre." },
      ],
      notes: [
        "Comprobaciones que hace: que base + IVA − retención den el total, que cada cuota de IVA corresponda a su base, la letra o el dígito de control del NIF del proveedor, que la factura esté a nombre de tu empresa, fechas futuras o de más de 4 años, y si esa factura del mismo proveedor ya está registrada.",
        "Avisa también si el documento es un albarán, una proforma o un presupuesto (no sirven para justificar el gasto), si es un abono, si lleva retención de IRPF o si los importes no están en euros.",
        "Si el documento no se puede leer (foto borrosa, PDF con contraseña, servicio saturado, clave de IA sin saldo), te lo dice y puedes rellenar el gasto a mano.",
        "Cada lectura queda registrada en la auditoría.",
      ],
    },
    {
      slug: "pagar-compra",
      title: "Pagar un gasto y exportar el libro de recibidas",
      summary: "Marca gastos como pagados y descarga el libro registro de facturas recibidas.",
      path: "/app/compras",
      roles: "Administrador",
      steps: [
        {
          title: "Localiza el gasto",
          text: "Filtra por concepto, número o proveedor y por **Estado** (**Pendiente** o **Pagada**), **Categoría** o fechas.",
          tip: "Los indicadores muestran lo **Pendiente de pago**, lo **Vencido**, el **Coste de subalquiler** y la **Base en la vista**.",
        },
        {
          title: "Registra el pago",
          text: "Pulsa **Pagar** en la fila. En **Registrar pago** elige la **Fecha de pago** y la **Cuenta**.",
        },
        {
          title: "Confirma",
          text: "Pulsa **Registrar pago**. Con una cuenta elegida se crea el movimiento bancario ya conciliado; con **Sin cuenta (caja)** solo se marca como pagada.",
        },
        {
          title: "Exporta el libro de recibidas",
          text: "Pulsa **Libro de recibidas** para descargar un CSV con fecha, número, NIF y nombre del proveedor, concepto, categoría, base, cuota de IVA, total, estado y fecha de pago.",
          tip: "Se exporta el periodo de los filtros Desde y Hasta, o el año en curso si no los usas.",
        },
      ],
    },
    {
      slug: "cuentas-bancarias",
      title: "Crear cuentas y añadir movimientos",
      summary: "Da de alta tus cuentas bancarias o la caja y apunta movimientos reales o previstos.",
      path: "/app/tesoreria",
      roles: "Administrador",
      steps: [
        {
          title: "Crea una cuenta",
          text: "En **Tesorería** pulsa **Cuenta**. Rellena **Nombre**, **IBAN**, **Saldo inicial** y **A fecha**, y pulsa **Crear**.",
          tip: "Puedes crear también una cuenta de caja para el efectivo.",
        },
        {
          title: "Selecciona la cuenta",
          text: "Pulsa la tarjeta de la cuenta para ver sus movimientos. Cada tarjeta muestra su saldo y cuántos movimientos tiene sin conciliar.",
        },
        {
          title: "Añade un movimiento",
          text: "Pulsa **Movimiento**, indica **Fecha**, **Importe** (positivo para entradas, negativo para salidas), **Concepto** y **Categoría**, y pulsa **Guardar**.",
          tip: "Si la fecha es futura, el movimiento queda como **Previsto** y solo cuenta en la previsión de caja.",
        },
        {
          title: "Filtra los movimientos",
          text: "Alterna entre **Todos** y **Sin conciliar**. La tabla muestra el saldo acumulado y el estado **Conciliado**, **Pendiente** o **Previsto**.",
        },
      ],
    },
    {
      slug: "importar-extracto",
      title: "Importar el extracto del banco",
      summary: "Carga los movimientos de tu banco desde un CSV para conciliarlos.",
      path: "/app/tesoreria",
      roles: "Administrador",
      steps: [
        {
          title: "Selecciona la cuenta",
          text: "En **Tesorería** pulsa la tarjeta de la cuenta a la que pertenece el extracto.",
        },
        {
          title: "Abre la importación",
          text: "Pulsa **Importar extracto**.",
        },
        {
          title: "Prepara el archivo",
          text: "El CSV debe tener las columnas fecha, concepto e importe, separadas por punto y coma o tabulador. Las fechas pueden ser dd/mm/aaaa o aaaa-mm-dd y los importes con coma decimal (por ejemplo -85,50).",
        },
        {
          title: "Carga los datos",
          text: "Elige el archivo o pega el contenido en el cuadro de texto y pulsa **Importar**.",
        },
        {
          title: "Revisa el resultado",
          text: "Verás cuántos movimientos se han importado y cuántos duplicados se han ignorado. Si alguna línea tiene errores, se muestra un aviso con las primeras.",
          tip: "Puedes importar extractos que se solapan: los movimientos con la misma fecha, concepto e importe ya existentes no se duplican.",
        },
      ],
    },
    {
      slug: "conciliar-movimientos",
      title: "Conciliar movimientos bancarios",
      summary: "Vincula cada movimiento del banco con un cobro, un gasto o una categoría.",
      path: "/app/tesoreria",
      roles: "Administrador",
      steps: [
        {
          title: "Muestra los pendientes",
          text: "En **Tesorería** elige la cuenta y pulsa **Sin conciliar**.",
        },
        {
          title: "Abre la conciliación",
          text: "Pulsa **Conciliar** en el movimiento.",
        },
        {
          title: "Asigna un cobro o un gasto",
          text: "En la pestaña **Con un cobro de factura** (entradas) o **Con un gasto** (salidas) verás los candidatos ordenados por coincidencia. Pulsa **Asignar** en el correcto.",
          tip: "Los candidatos con importe exacto aparecen primero y destacados. Al asignar una factura se registra el cobro por el importe del movimiento.",
        },
        {
          title: "O solo categoriza",
          text: "Para comisiones, impuestos o traspasos, ve a **Solo categorizar**, elige la **Categoría** y pulsa **Marcar como conciliado**.",
        },
        {
          title: "Deshaz si te equivocas",
          text: "En un movimiento conciliado con un gasto o una categoría pulsa **Deshacer conciliación**. El gasto vuelve a quedar pendiente.",
          tip: "Los movimientos vinculados a un cobro de factura no se desconcilian desde aquí: corrige el cobro con un cobro negativo desde la factura (en una factura cobrada, **Más acciones** > **Corregir cobro**).",
        },
      ],
      notes: ["Para borrar un movimiento conciliado, deshaz antes la conciliación. Los movimientos previstos se borran con su icono de papelera."],
    },
    {
      slug: "prevision-de-caja",
      title: "Consultar la previsión de caja",
      summary: "Anticipa los próximos 90 días de tesorería y detecta a tiempo los saldos negativos.",
      path: "/app/tesoreria",
      roles: "Administrador",
      steps: [
        {
          title: "Revisa los indicadores",
          text: "En **Tesorería** tienes **Saldo total**, **Cobros previstos** (facturas emitidas pendientes), **Pagos previstos** (gastos pendientes) y **Saldo a 30 días**.",
        },
        {
          title: "Lee el gráfico",
          text: "**Previsión de caja · 90 días** suma al saldo actual los cobros por fecha de vencimiento, resta los pagos pendientes y aplica los movimientos previstos.",
          tip: "Las facturas ya vencidas se prevén cobradas en 7 días.",
        },
        {
          title: "Detecta el mínimo",
          text: "La etiqueta **Mínimo** indica el saldo más bajo del periodo y su fecha. Se marca en rojo si es negativo.",
        },
        {
          title: "Añade previsiones",
          text: "Para nóminas, impuestos u otros pagos conocidos, crea un **Movimiento** con fecha futura y aparecerá en la previsión.",
        },
      ],
    },
  ],
};
