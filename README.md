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
| 🧠 **CLP** | Cartões digitais e analógicos, com o programa em diagrama de blocos |
| 🛡️ **Média tensão** | TC, TP, disjuntor 52, relé de proteção (50/51, 67, 27/59, 79, 86…) com IHM e oscilografia |
| 📈 **Análise** | Coordenograma, verificação do projeto e modo de treinamento com defeitos ocultos |
| 📄 **Documentação** | Carimbo, revisões, numeração de fios, régua de bornes e listas em Excel |
| 📤 **Exportação** | DXF para AutoCAD (layouts prontos e blocos com atributos), PDF vetorial, SVG e PNG |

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

- **QTA completo:** 8 folhas, com CLP, alarmes e lista de componentes.
- **Cubículo de MT 13,8 kV:** aplique uma falta e acompanhe o trip, o religamento e o bloqueio.

<details>
<summary><b>📁 Estrutura do código</b></summary>

| Arquivo | Conteúdo |
|---|---|
| `js/core.js` | Geometria, potenciais e topologia |
| `js/library.js` | Componentes |
| `js/editor.js` | Documento, ferramentas e desenho |
| `js/sim.js` | Motor de simulação |
| `js/protecao.js` | Correntes, faltas e relé de proteção |
| `js/fbd.js` | Programa do CLP |
| `js/dxf.js` | Exportação DXF e PDF |
| `js/app.js` | Interface, menus e arquivos |
| `js/tools.js` | Ferramentas de projeto e análise |
| `js/ui.js` | Menus, paleta e painel de propriedades |
| `js/examples.js`, `qta.js`, `ex_cubiculo.js` | Exemplos |

</details>

> [!NOTE]
> O modelo elétrico é didático (sistema radial, fasores simplificados). Ele não substitui um estudo de proteção.
