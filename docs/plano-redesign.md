# Redesign do DevMédias

## Etapas

1. Migrar código e testes para TypeScript estrito. Configurar Biome para lint e Prettier para formatação. Incluir verificação de tipos no build e validar respostas da API em runtime.
2. Adotar shadcn/ui e Tailwind CSS. Criar layout mobile-first com seletores de curso e ano, cards contendo código, nome e média, e calculadora acessível ao selecionar uma matéria. Adaptar layout para desktop.
3. Centralizar estado com React Context e `useReducer`. Persistir curso, ano, seleção de matérias, notas e última média calculada em `localStorage` versionado.
4. Permitir adicionar várias matérias de todo o catálogo de uma vez, com busca por nome ou código. Permitir remover qualquer matéria. O catálogo atual não fornece classificação de eletivas.
5. Mostrar última média calculada em cada card. Marcar média desatualizada ao modificar notas e atualizá-la após cálculo bem-sucedido. Preservar cálculo de notas necessárias para atingir uma meta.
6. Oferecer botão de redefinição ao lado de Instituto Mauá de Tecnologia, com confirmação. Limpar todo estado persistido da aplicação e impedir que respostas de cálculos anteriores repovoem dados após redefinição.

## Critérios de aceite

- Build, verificação de tipos, lint, formatação e testes passam.
- Interface funciona em telas mobile e desktop.
- Reabrir página restaura último curso, ano, matérias selecionadas, notas e médias.
- Trocar curso ou ano carrega lista padrão correspondente, inclusive ao voltar à seleção anterior.
- Notas e médias permanecem vinculadas ao código da matéria, inclusive após remoção ou troca de curso e ano.
- Busca permite selecionar e adicionar várias matérias em uma única ação.
- Editar notas sinaliza média desatualizada. Novo cálculo bem-sucedido atualiza card, inclusive após reabrir página.
- Confirmar redefinição limpa dados locais e restaura estado inicial.
