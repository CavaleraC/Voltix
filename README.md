<div align="center">

# ⚡ Voltix

**Editor e simulador de esquemas elétricos no navegador**

Comando, potência, CLP e proteção de média tensão, com exportação para DXF e PDF.

![JavaScript puro](https://img.shields.io/badge/JavaScript-puro-f7df1e?logo=javascript&logoColor=black)
![Sem instalação](https://img.shields.io/badge/instala%C3%A7%C3%A3o-nenhuma-2ea44f)
![Interface em português](https://img.shields.io/badge/interface-portugu%C3%AAs-0b7285)

</div>

---

## 🚀 Começar

Abra o `index.html` no Chrome, no Edge ou no Firefox. Não precisa instalar nada.

Para ver o que a plataforma faz, vá em **Arquivo → Abrir exemplo** e aperte **F5** para simular.

## ✨ O que faz

| | |
|---|---|
| 🖊️ **Desenho** | 100+ componentes, fios ortogonais com saltos, várias folhas, régua de colunas e referências cruzadas (`FL.02-4`) |
| ▶️ **Simulação** | Contatores, temporizadores, motores, curtos e proteções reagindo em tempo real |
| 🧠 **CLP** | Cartões digitais e analógicos, programa em diagrama de blocos e painel de operação 7″ na simulação (teclas F1–F6, alarmes com reconhecimento, tendência e E/S) |
| 🖥️ **Editor de IHM** | Aba **+ Tela**: telas 800 × 480 do painel com reservatórios e barras (limites vindos dos comparadores), campos de valor e de entrada, indicadores, equipamentos, botões de comando, troca de tela, lista de alarmes e tendência; na simulação a tela é operada no painel ou na própria aba |
| 🛡️ **Média tensão** | TC, TP, disjuntor 52, relé de proteção (50/51, 67, 27/59, 79, 86…) com frente de relé (LEDs, visor e teclas), bancada de ensaio e oscilografia |
| 📈 **Análise** | Coordenograma, verificação do projeto (inclusive textos encavalados) e modo de treinamento com defeitos ocultos |
| 📄 **Documentação** | Capa com dados do projeto e histórico de revisões, carimbo, lista de componentes por especificação, numeração de fios, régua de bornes e listas em Excel |
| 📤 **Exportação** | DXF para AutoCAD (capa, layouts prontos, camadas por função e blocos com atributos), PDF vetorial com as mesmas espessuras de linha e a mesma fonte ROMANS, SVG e PNG |

## ⌨️ Atalhos

| Tecla | Ação |
|---|---|
| `F5` / `F8` | Simular / voltar à edição |
| `Ctrl+K` | Paleta de comandos |
| `Ctrl+H` | Localizar e substituir |
| `Ctrl+P` | Imprimir |
| `L` / `Q` / `E` | Linha / retângulo / elipse |
| `Shift+V` / `Shift+H` | Fio trifásico vertical / horizontal |

## 📚 Exemplos

- **Partida direta, temporizador e reversão:** os circuitos básicos de comando.
- **QTA completo:** capa, 5 folhas e 2 programas de CLP, com alarmes e lista de componentes.
- **Cubículo de MT 13,8 kV:** aplique uma falta e acompanhe o trip, o religamento e o bloqueio.
- **Subestação 13,8 kV / 380 V:** curto calculado pela rede, partida de motor, seletividade e coordenograma.
- **Controle de nível com CLP analógico:** transmissor 4–20 mA, comparador com histerese, indicador de painel e duas telas de IHM, Processo e Tendência (clique na CPU).

Todos os exemplos abrem com descrição técnica nos equipamentos, revisão 0 (emissão inicial) e grupos de colunas.

<details>
<summary><b>📁 Estrutura do código</b></summary>

| Arquivo | Conteúdo |
|---|---|
| `js/core.js` | Geometria, potenciais e topologia |
| `js/library.js` | Componentes |
| `js/editor.js` | Documento, ferramentas e desenho |
| `js/formato.js` | Formato A3, carimbo, capa e revisões |
| `js/logo.js` | Conversão da logo em contornos para o DXF |
| `js/romans.js` | Fonte ROMANS em traços |
| `js/sim.js` | Motor de simulação |
| `js/protecao.js` | Correntes, faltas e relé de proteção |
| `js/fbd.js` | Programa do CLP |
| `js/dxf.js` | Exportação DXF e PDF |
| `js/app.js` | Interface, menus e arquivos |
| `js/tools.js` | Ferramentas de projeto e análise |
| `js/ui.js` | Menus, paleta e painel de propriedades |
| `js/hmi.js` | IHM do relé e painel de operação do CLP |
| `js/hmi_editor.js` | Editor de telas da IHM do CLP e seus objetos |
| `js/overlap.js` | Verificação de textos encavalados |
| `js/examples.js`, `qta.js`, `ex_cubiculo.js`, `ex_extra.js` | Exemplos |

</details>

> [!NOTE]
> O modelo elétrico é didático (sistema radial, fasores simplificados). Ele não substitui um estudo de proteção.
