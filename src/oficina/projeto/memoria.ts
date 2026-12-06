// The judge's own implementations of the Lista de tarefas interfaces (#246): what the requirement change builds the app with,
// through the player's criarApp. Their shape is RepositorioDeTarefas and Avisador as the course teaches them (cursoTarefasRef.ts).

interface Linha {
  id: number
  aluno: string
  titulo: string
  concluida: boolean
  criadaEm: string
}

type Mudanca = { titulo?: string; concluida?: boolean }

/** Tasks kept in memory, newest first, each seen only by its owner; and an Avisador that writes `{ aluno, tarefa }` in `avisos`. */
export function dependenciasDoJuiz(avisos: unknown[]) {
  const linhas: Linha[] = []
  let proximo = 1
  const publica = ({ id, titulo, concluida, criadaEm }: Linha) => ({ id, titulo, concluida, criadaEm })
  const dono = (aluno: string, id: number) => linhas.find((l) => l.id === id && l.aluno === aluno)
  return {
    tarefas: {
      listar: async (aluno: string, concluida?: boolean) =>
        linhas
          .filter((l) => l.aluno === aluno && (concluida === undefined || l.concluida === concluida))
          .sort((a, b) => b.id - a.id)
          .map(publica),
      async criar(aluno: string, titulo: string) {
        const linha = { id: proximo++, aluno, titulo, concluida: false, criadaEm: new Date().toISOString() }
        linhas.push(linha)
        return publica(linha)
      },
      buscar: async (aluno: string, id: number) => {
        const linha = dono(aluno, id)
        return linha && publica(linha)
      },
      async editar(aluno: string, id: number, mudanca: Mudanca) {
        const linha = dono(aluno, id)
        if (!linha) return undefined
        if (mudanca.titulo !== undefined) linha.titulo = mudanca.titulo
        if (mudanca.concluida !== undefined) linha.concluida = mudanca.concluida
        return publica(linha)
      },
      async apagar(aluno: string, id: number) {
        const linha = dono(aluno, id)
        if (linha) linhas.splice(linhas.indexOf(linha), 1)
        return linha !== undefined
      },
    },
    avisador: {
      tarefaConcluida: async (aluno: string, tarefa: unknown) => void avisos.push({ aluno, tarefa }),
    },
  }
}
