# Guía Docente y de Despliegue — Radar Onix · INTEC (LIF305)

Esta guía resume cómo utilizar el modo académico **INTEC LIF305** de **Radar Onix** en la asignatura **LIF305 – Portafolios e Instrumentos de Inversión**, cómo operarlo hoy en **Streamlit Community Cloud** y cómo migrarlo luego al servidor institucional de **INTEC** mediante Docker.

---

## 1. Mapa de la asignatura LIF305 en la aplicación

Para entrar directamente al modo académico desde cualquier despliegue, comparte la URL añadiendo `?mode=intec` (por ejemplo: `https://tu-app.streamlit.app/?mode=intec` o `http://servidor-intec:3000/?mode=intec`). También puede cambiarse en cualquier momento con el selector **Simple · INTEC LIF305 · Experto** en la cabecera.

| Unidad del programa | Semanas | Qué practican los estudiantes en la herramienta |
| --- | --- | --- |
| **Temas I y II**<br>Retorno, Riesgo, Correlaciones y VaR | 1–4 | Canastas pedagógicas o 2–15 símbolos libres, frecuencia diaria/semanal/mensual, editor interactivo de pesos, retorno aritmético vs. CAGR, varianza, desviación estándar, asimetría, curtosis, **Ratio de Diversificación**, **matrices de correlación y covarianza**, **contribución al riesgo (MCR/CCR/PCR)** y **Valor en Riesgo (VaR / CVaR)** por los 3 métodos (Paramétrico, Histórico y Monte Carlo con Cholesky) + histograma con curva Normal. |
| **Tema III**<br>Frontera Eficiente y Tasa Cierta | 5–6 | **Frontera eficiente exacta** con restricción *long-only* ($w_i \ge 0$) superpuesta a la frontera **con ventas descubiertas**, nube factible aleatoria, **Recta de Asignación de Capitales (CAL)**, control en vivo de $R_f$, **simulador del Teorema de Separación** (por % en riesgoso $y$ o aversión al riesgo $A$ con curva de indiferencia) y envío de pesos óptimos a *Mi Cartera*. |
| **Tema IV**<br>Modelo de Equilibrio CAPM | 7–8 | **Recta del Mercado de Títulos (SML)** con detección visual de alfa (infravalorado/sobrevalorado), comparativa **CML vs. SML**, **regresión característica (SCL / OLS)** por activo y cartera ($\beta$, Beta de Blume, $t(\beta)$, $R^2$), descomposición **riesgo sistemático vs. idiosincrático**, opción de $E(R_m)$ manual y calculadora de **Costo de Capital ($K_e$) y WACC** (con referencia ISR RD 27 % y prima riesgo país opcional). |
| **Tema V**<br>Evaluación y Monitoreo | 9–10 | **TWRR (Gestor) vs. MWRR / TIR (Inversor)** con escenarios de aportes/retiros; las **5 medidas ajustadas por riesgo** (**Jensen, Treynor, Sharpe, Modigliani $M^2$, Tracking Error e Information Ratio**); tabla comparativa de carteras; **monitoreo en el tiempo** (Rebalanceo vs. Buy & Hold, deriva de pesos y Drawdown); **Carteras guardadas** y **Casos de Estudio compartibles (`.json`)**. |

---

## 2. Flujo recomendado para clases, prácticas y exposición final

1. **Repartir un caso uniforme a todo el salón:** el profesor configura una cartera (activos, pesos, horizonte, $R_f$, benchmark) y pulsa **Exportar caso (.json)** en *Tema V*. Los estudiantes lo cargan con **Importar caso (.json)** para trabajar exactamente con los mismos parámetros.
2. **Entregables de estudiantes:**
   - **Excel:** cada unidad tiene su botón **Exportar CSV** (con BOM UTF-8, abre directo con acentos en Excel).
   - **PDF / Impresión:** el botón **Imprimir / Guardar PDF** en la parte superior oculta menús y botones y genera un informe limpio en fondo blanco listo para entregar.
3. **Contingencia en clase (sin internet o límite de Yahoo):** si durante un examen o clase Yahoo Finance limita peticiones, el botón **Datos de práctica offline** carga al instante una cartera multi-activo determinística de 3 años (`SPY, QQQ, EFA, TLT, GLD`) idéntica para todos los estudiantes.

---

## 3. Operación hoy en Streamlit Community Cloud

- Archivo de entrada: `streamlit_app.py` (Python 3.12).
- **Concurrencia en aula:** el servidor interno de Node comparte la misma caché en memoria (15 min) y en disco (12 h) entre todos los alumnos conectados a la instancia, **deduplica peticiones simultáneas en vuelo** tanto en `/api/charts` como en `/api/quotes`, y conserva un **respaldo vencido de 7 días** por si Yahoo responde con error temporal.
- **Consejo antes de iniciar una clase de 30+ alumnos:** 5 minutos antes de la sesión, el profesor puede abrir la URL `?mode=intec` y cargar la canasta del día una sola vez; así los datos quedan en caché y los estudiantes cargan al instante sin volver a consultar a Yahoo.

---

## 4. Despliegue futuro en el servidor de INTEC (Docker)

Cuando INTEC habilite un servidor institucional (Linux con Docker), la aplicación corre directamente en **Node.js 22** sin necesidad de envolverla en Streamlit, logrando menor latencia y mayor capacidad simultánea:

```bash
# 1. Clonar el repositorio en el servidor
git clone https://github.com/polimanmc-arch/Onix-Radar.git
cd Onix-Radar

# 2. Compilar y levantar el contenedor en segundo plano
docker compose up -d --build

# 3. Verificar estado de salud
curl http://localhost:3000/api/health
```

- **Puerto por defecto:** `3000` (configurable con `PORT=8080 docker compose up -d`).
- **Persistencia de caché:** el volumen Docker `onix_cache` conserva `/app/.cache` entre reinicios.
- **Acceso con HTTPS:** colocar detrás del proxy inverso institucional (Nginx, Caddy o Traefik) apuntando a `http://127.0.0.1:3000`.
- **Actualización:** `git pull && npm run build:client && docker compose up -d --build` (o directamente `git pull && docker compose up -d --build`, ya que los archivos compilados `public/app/compiled/` se versionan en el repositorio).
