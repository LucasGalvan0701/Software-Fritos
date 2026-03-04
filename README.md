# 🥟 Negocio de Fritos MVP - Sistema de Control Total

Este es un sistema de Punto de Venta (POS) y Gestión Financiera diseñado específicamente para un negocio de fritos, optimizado para uso en dispositivos Android y entornos con alta luminosidad (exposición al sol).

## 🚀 Propósito del Proyecto
El sistema resuelve los problemas críticos del día a día en un puesto de fritos:
1.  **Caos en Hora Pico:** Registro rápido con nombres personalizados para no olvidar cobros.
2.  **Cuentas Claras:** Cálculo automático de rentabilidad real (Ventas - Gastos).
3.  **Gastos Prorrateados:** Distribución de compras grandes (ej: bulto de papa) a lo largo de varios días para ver la ganancia real diaria.
4.  **Bodega Dinámica:** Activación/Desactivación de productos según la producción del día.
5.  **Historial:** Seguimiento de los últimos 25+ días de operación.

---

## 🛠️ Tecnologías Utilizadas
- **Frontend:** HTML5, CSS3 (Vanilla), JavaScript (ES6+).
- **Base de Datos:** [Supabase](https://supabase.com/) (PostgreSQL en la nube).
- **Iconografía:** Emojis y símbolos nativos para ligereza.
- **Tipografía:** Google Fonts - Outfit.

---

## ✨ Funcionalidades Principales

### 1. Punto de Venta (Venta)
- **Interfaz Táctil:** Botones grandes diseñados para dedos con grasa o guantes.
- **Doble Flujo de Pago:**
    - **Guardar Pedido (Naranja):** Guarda el pedido con un nombre (ej: "Señor Camisa Roja") para cobrar cuando el cliente termine de comer.
    - **Cobro Directo (Verde):** Para ventas rápidas "para llevar".
- **Selector de Cantidad Numérico:** Optimizado para abrir el teclado numérico en Android automáticamente.

### 2. Pedidos Pendientes
- Lista de clientes que están consumiendo.
- Un solo toque para marcar como "Cobrado".

### 3. Bodega (Inventario)
- **Gestión de Stock:** Activa solo lo que preparaste hoy para evitar errores al marcar.
- **Edición Rápida:** Botón de lápiz (✎) para actualizar precios o eliminar productos obsoletos.

### 4. Ganancias (Finanzas)
- **Tarjetas de Resumen:**
    - **Hoy:** Ganancia neta (Ventas hoy - Gastos diarios).
    - **Semanal:** Resumen de Lun a Dom (Ventas vs Gastos reales).
    - **Mensual:** Acumulado del mes en curso.
- **Historial de Operaciones:** 
    - Agrupado por semanas.
    - Desglose diario al hacer clic (Muestra hora, cliente, productos y utilidad neta).

### 5. Alta Visibilidad (Solar Mode)
- Diseño con fondo blanco puro y contrastes altos para que la pantalla sea legible bajo el sol intenso.

---

## 🗄️ Estructura de la Base de Datos (Supabase)

El sistema utiliza tres tablas principales:
- `products`: Almacena nombre, precio y estado (activo/inactivo).
- `orders`: Registra ventas, ítems (en formato JSON), total y fechas de creación/pago.
- `expenses`: Guarda compras de insumos, monto y días de duración del insumo.

---

## 🔧 Instalación y Configuración

1.  **Clonar/Descargar** los archivos: `index.html`, `style.css`, y `app.js`.
2.  **Configurar Supabase**:
    - Crea un proyecto en [Supabase](https://supabase.com/).
    - Ejecuta el script SQL de creación de tablas (provisto en el chat).
    - Copia tu `URL` y `Anon Key` en las primeras líneas de `app.js`.
3.  **Ejecutar**: Abre `index.html` en cualquier navegador (Chrome recomendado en Android).

---

## 📈 Inyección de Datos Históricos
Para probar los reportes, puedes usar el script de inyección en la consola del navegador (F12) que genera 25 días de ventas y gastos automáticos.

---

**Desarrollado con ❤️ para optimizar negocios de fritos locales.**
