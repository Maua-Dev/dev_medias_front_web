# Persistência local por código da matéria

Notas e última média calculada ficam no `localStorage`, identificadas pelo código da matéria. Uma matéria pode integrar vários cursos e anos, e compartilhar seus dados entre esses vínculos evita duplicação e perda de progresso ao mudar a seleção. Curso e ano selecionados também ficam persistidos, e o usuário pode redefinir todos os dados locais mediante confirmação.

A seleção personalizada de matérias é restaurada ao reabrir a página. Trocar curso ou ano restaura a lista padrão do catálogo para o contexto escolhido, preservando notas e médias de todas as matérias. Remover uma matéria preserva seus dados. O estado usa React Context e `useReducer`, com persistência centralizada e versionada.

A ordem das matérias selecionadas permanece alfabética até a primeira reordenação. A ordem personalizada é persistida junto da seleção, e novas matérias são adicionadas ao final da lista personalizada. Trocar curso ou ano restaura a ordem alfabética.
