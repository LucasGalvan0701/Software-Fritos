-- # 🗄️ Esquema de Base de Datos para Negocio de Fritos (Supabase)

-- 1. Tabla de Productos (Bodega)
-- Almacena el nombre, precio y estado de los productos (activo/inactivo).
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tabla de Pedidos y Ventas
-- paid_at: Si es NULL, el pedido es "PENDIENTE". Si tiene fecha, es una "VENTA PAGADA".
-- customer_name: Nombre del cliente o el resumen "Directo: 2x Papa..."
-- items: Un JSON con la lista de productos comprados.
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name TEXT,
  items JSONB NOT NULL,
  total INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

-- 3. Tabla de Gastos
-- days: Cantidad de días en los que se divide el gasto (ej: un bulto que dura 3 días).
CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  description TEXT NOT NULL,
  amount INTEGER NOT NULL,
  days INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- # 🛡️ Políticas de Seguridad (RLS)
-- Esto permite que tu aplicación de JS lea y escriba sin errores de "Permission Denied".
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Acceso total productos" ON products FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acceso total pedidos" ON orders FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acceso total gastos" ON expenses FOR ALL USING (true) WITH CHECK (true);

-- # 🚀 Datos Iniciales y Script de Historial (Opcional)
-- Ejecuta esto si quieres empezar con ejemplos y 25 días de datos inyectados.

-- Inyectar productos bases
INSERT INTO products (name, price) VALUES 
('Empanada Carne', 2500),
('Carimañola', 3000),
('Papa Rellena', 3500);

-- Script de inyección masiva para 25 días (Ejecutar todo el bloque DO)
DO $$
DECLARE
    i INT;
    fecha DATE;
BEGIN
    FOR i IN 0..25 LOOP
        fecha := CURRENT_DATE - i;
        FOR j IN 1..(8 + FLOOR(RANDOM() * 5)) LOOP
            INSERT INTO orders (customer_name, items, total, created_at, paid_at)
            VALUES (
                'Venta Histórica',
                '[{"name": "Inyectado", "qty": 2, "price": 2500}]'::jsonb,
                5000 + (FLOOR(RANDOM() * 5000)),
                fecha + (j * interval '1 hour'),
                fecha + (j * interval '1 hour' + interval '10 minutes')
            );
        END LOOP;
        IF i % 5 = 0 THEN
            INSERT INTO expenses (description, amount, days, created_at)
            VALUES ('Compra Insumos (Lote)', 60000 + (FLOOR(RANDOM() * 20000)), 5, fecha);
        END IF;
    END LOOP;
END $$;
