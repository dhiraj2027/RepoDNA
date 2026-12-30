import { parse } from '@babel/parser'
import babel from '@babel/traverse'
const traverse = babel.default || babel
const name = (n) => n?.name ?? n?.value
const at = (node) => ({
  line: node.loc.start.line,
  column: node.loc.start.column + 1,
  end: node.loc.end.line,
})
export function parseModule(file, code) {
  const ast = parse(code, {
    sourceType: 'unambiguous',
    plugins: ['jsx', 'decorators-legacy'],
    allowReturnOutsideFunction: true,
  })
  const imports = [],
    exports = [],
    symbols = [],
    calls = [],
    references = []
  const declarations = new Map(),
    imported = new Map(),
    pending = []
  const slice = (n) => code.slice(n.start, n.end).slice(0, 90)
  function declare(p) {
    const n = p.node,
      parent = p.parent
    const label = String(
      name(n.id) ||
        name(n.key) ||
        name(parent.id) ||
        name(parent.key) ||
        (parent.type === 'ExportDefaultDeclaration' ? 'default' : 'anonymous'),
    )
    const owner = p.findParent((q) => declarations.has(q.node))
    const scope = owner ? declarations.get(owner.node).name : 'module'
    const type = p.isClass()
      ? 'class'
      : p.isMethod()
        ? 'method'
        : /^[A-Z]/.test(label)
          ? 'component'
          : 'function'
    const id = [file, scope, label, n.start].join(':')
    const item = {
      id,
      file,
      name: label,
      scope,
      type,
      ...at(n),
      params: (n.params || []).map(slice),
      complexity: 1,
    }
    if (
      parent.type === 'CallExpression' &&
      ['get', 'post', 'put', 'delete', 'patch'].includes(parent.callee.property?.name)
    )
      item.handler = true
    symbols.push(item)
    declarations.set(n, item)
    if (parent.type === 'VariableDeclarator' && parent.id.type === 'Identifier')
      declarations.set(parent, item)
  }
  function dependency(n, specifier, kind, bindings = []) {
    const item = {
      specifier: typeof specifier === 'string' ? specifier : null,
      kind,
      ...at(n),
      bindings,
    }
    imports.push(item)
    return imports.length - 1
  }
  function record(p, n, kind) {
    const member =
      ['MemberExpression', 'OptionalMemberExpression', 'JSXMemberExpression'].includes(n.type) &&
      (!n.computed || n.property.type === 'StringLiteral')
    const local = (member ? n.object : n).name
    const binding = local && p.scope.getBinding(local)
    const from = declarations.get(p.getFunctionParent()?.node)?.id || file
    pending.push({
      binding: binding?.constantViolations.length === 0 ? binding.path.node : undefined,
      local,
      call: {
        from,
        kind,
        file,
        ...at(p.node),
        name: slice(n),
        arity:
          kind === 'call' && !p.node.arguments.some((a) => a.type === 'SpreadElement')
            ? p.node.arguments.length
            : undefined,
        member: member ? name(n.property) : undefined,
      },
    })
  }
  function expose(p, n, label) {
    const lexical = n?.type === 'Identifier' ? p.scope.getBinding(n.name) : null
    const binding = lexical
      ? lexical.constantViolations.length
        ? undefined
        : lexical.path.node
      : n
    pending.push({ binding, entry: { name: label, ...at(p.node) } })
  }
  traverse(ast, {
    Function: declare,
    Class: declare,
    'IfStatement|ConditionalExpression|Loop|CatchClause|LogicalExpression|SwitchCase'(p) {
      const owner = declarations.get(p.getFunctionParent()?.node)
      if (owner && (!p.isSwitchCase() || p.node.test)) owner.complexity++
    },
    ImportDeclaration(p) {
      const n = p.node
      const bindings = n.specifiers.map((s) => ({
        local: s.local.name,
        name: name(s.imported) || (s.type === 'ImportDefaultSpecifier' ? 'default' : '*'),
        unused: !p.scope.getBinding(s.local.name)?.referenced,
      }))
      const index = dependency(n, n.source.value, 'import', bindings)
      n.specifiers.forEach((s, i) => imported.set(s, { index, name: bindings[i].name }))
    },
    ExportDefaultDeclaration(p) {
      expose(p, p.node.declaration, 'default')
    },
    ExportNamedDeclaration(p) {
      const n = p.node
      if (n.source) {
        const index = dependency(n, n.source.value, 're-export')
        for (const s of n.specifiers)
          exports.push({ name: name(s.exported), remote: name(s.local), index, ...at(n) })
      } else {
        if (n.declaration)
          for (const [key, value] of Object.entries(
            p.get('declaration').getOuterBindingIdentifiers(),
          ))
            expose(p, value, key)
        for (const s of n.specifiers) expose(p, s.local, name(s.exported))
      }
    },
    ExportAllDeclaration({ node: n }) {
      exports.push({ name: '*', index: dependency(n, n.source.value, 're-export'), ...at(n) })
    },
    AssignmentExpression(p) {
      const { left, right } = p.node
      if (left.type !== 'MemberExpression' || p.node.operator !== '=') return
      const key = (m) =>
        m.computed
          ? m.property.type === 'StringLiteral'
            ? m.property.value
            : undefined
          : m.property.name
      const moduleExports = (m) =>
        m.type === 'MemberExpression' &&
        m.object.name === 'module' &&
        !p.scope.hasBinding('module') &&
        key(m) === 'exports'
      if (moduleExports(left)) {
        expose(p, right, 'default')
        if (right.type === 'ObjectExpression')
          for (const prop of right.properties)
            if (prop.key) expose(p, prop.value || prop, name(prop.key))
      } else if (
        key(left) !== undefined &&
        (moduleExports(left.object) ||
          (left.object.name === 'exports' && !p.scope.hasBinding('exports')))
      )
        expose(p, right, key(left))
    },
    'CallExpression|OptionalCallExpression'(p) {
      const n = p.node,
        c = n.callee
      if (c.type === 'Import' || (c.name === 'require' && !p.scope.hasBinding('require'))) {
        const index = dependency(
          n,
          n.arguments[0]?.type === 'TemplateLiteral' && !n.arguments[0].expressions.length
            ? n.arguments[0].quasis[0].value.cooked
            : n.arguments[0]?.value,
          c.type === 'Import' ? 'dynamic' : 'require',
        )
        if (p.parent.type === 'VariableDeclarator' && c.name === 'require') {
          const names = new Map()
          for (const prop of p.parent.id.properties || [])
            if (prop.value?.type === 'Identifier') names.set(prop.value.name, name(prop.key))
          imports[index].bindings = Array.from(names, ([local, name]) => ({ local, name }))
          imported.set(p.parent, {
            index,
            name: p.parent.id.type === 'Identifier' ? 'default' : undefined,
            names,
          })
        }
      } else record(p, c, 'call')
    },
    NewExpression(p) {
      record(p, p.node.callee, 'call')
    },
    'MemberExpression|OptionalMemberExpression'(p) {
      if (p.parent.callee === p.node || p.parent.left === p.node || !p.get('object').isIdentifier())
        return
      const binding = p.scope.getBinding(p.node.object.name)
      if (
        binding?.path.isImportNamespaceSpecifier() ||
        binding?.path.node.init?.callee?.name === 'require'
      )
        record(p, p.node, 'reference')
    },
    ReferencedIdentifier(p) {
      // Include callbacks passed by value, keeping them distinct from invocations.
      if (
        !p.isIdentifier() ||
        p.parent.callee === p.node ||
        p.parent.type.startsWith('Export') ||
        p.parent.object === p.node
      )
        return
      const binding = p.scope.getBinding(p.node.name)
      if (
        binding?.kind === 'module' ||
        binding?.path.node.init?.callee?.name === 'require' ||
        binding?.path.isFunctionDeclaration() ||
        binding?.path.isClassDeclaration() ||
        (binding?.path.isVariableDeclarator() &&
          (binding.path.get('init').isFunction() || binding.path.get('init').isClassExpression()))
      )
        record(p, p.node, 'reference')
    },
    JSXOpeningElement(p) {
      if (p.node.name.type === 'JSXMemberExpression' || /^[A-Z]/.test(p.node.name.name))
        record(p, p.node.name, 'render')
    },
  })
  // Bind references after visiting the entire file to include hoisted declarations.
  for (const { binding, call, entry, local } of pending) {
    const id = declarations.get(binding)?.id
    const ref = imported.get(binding)
    if (call)
      (call.kind === 'reference' ? references : calls).push({
        ...call,
        to: call.member ? undefined : id,
        index: ref?.index,
        remote: call.member
          ? ref?.name === '*' || ref?.names?.size === 0
            ? call.member
            : undefined
          : ref?.names?.get(local) || ref?.name,
      })
    else exports.push({ ...entry, id, index: ref?.index, remote: ref?.name })
  }
  return { imports, exports, symbols, calls, references }
}
