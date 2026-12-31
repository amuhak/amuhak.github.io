"""Recomputes every question in src/shops/school/questions.js with sympy. python scripts/school_check.py"""
import json, os, re
from sympy import Matrix, Rational as R, eye, nsimplify, simplify, solve, sqrt, symbols, linsolve
Q = json.loads(re.split(r'export default', open(os.path.join(os.path.dirname(__file__), '../src/shops/school/questions.js'), encoding='utf-8').read(), maxsplit=2)[-1])
h, k, l = symbols('h k l'); by = {q['k']: q for q in Q}
def num(s): s = s.replace('−', '-').strip(); return nsimplify(s, rational=True) if re.fullmatch(r'-?[\d.]+', s) else {'h': h, 'k': k}[s]
def mats(s): return [Matrix([[num(c) for c in r.replace('|', ' ').split()] for r in m.split(';')]) for m in re.findall(r'\[([^\]]*)\]', s)]
def nums(s): return [sqrt(num(m[1])) if m[1] else num(m[2]) for m in re.finditer(r'√\{(\d+)\}|(−?[\d.]+)', s)]
def frac(s): a = [num(v) for v in s.strip('{}').split('/')]; return a[0] / a[-1]
def same(name, right, options):
    hit = [i for i, o in enumerate(options) if (o == right if not isinstance(right, Matrix) else simplify(o - right).is_zero_matrix)]; assert hit == [0], (name, right, options); print(f'{name:20} {str(right):44} first answer is the only match')
q = by['eigenvalues']; A = mats(q['q'][1])[0]; same('eigenvalues', set(A.eigenvals()), [set(nums(a)) for a in q['a']]); assert (A.trace(), A.det()) == (7, 10) and A.charpoly(l).as_expr().expand() == ((l - 2) * (l - 5)).expand()
q = by['rank']; m, n, r = [int(v) for v in re.findall(r'\d+', q['q'][0])]; Z = Matrix(m, n, lambda i, j: 1 if i == j and int(i) < r else 0); same('rank', len(Z.nullspace()), [int(a) for a in q['a']])
q = by['consistent systems']; M = mats(q['q'][1])[0]; e = M.copy(); e[1, :] = e[1, :] + 2 * e[0, :]; assert e[1, :] == Matrix([[0, 0, h + 6]]); same('consistent systems', {'only': solve(e[1, 2], h)[0]}, [{'only': num(a.split('=')[1])} if '=' in a else a for a in q['a']])
u, v = symbols('u v'); assert linsolve(M.subs(h, -6), u, v) and not linsolve(M.subs(h, 6), u, v)
q = by['linear maps']; turn, flip = Matrix([[0, -1], [1, 0]]), Matrix([[1, 0], [0, -1]]); assert mats(q['w'][0]) == [flip, turn]; same('linear maps', flip * turn, [mats(a)[0] for a in q['a']])
q = by['Leontief']; C, d = mats(q['q'][1]); same('Leontief', (eye(2) - C).inv() * d, [mats(a)[0] for a in q['a']]); w = mats(q['w'][1]); assert w[0] == (eye(2) - C).inv() and w[1] == d and w[2] == w[0] * d
q = by['determinants']; A = Matrix.diag(3, 1, 1); B = Matrix([[1, 2, 0], [0, 3, 1], [5, 1, 0]]); B[0, :] = B[0, :] * R(3) / B.det(); assert A.det() == B.det() == 3 and (2 * A.inv()).det() == (2 * B.inv()).det() == 8 * R(1, 3); same('determinants', (2 * B.inv()).det(), [frac(a) for a in q['a']])
q = by['projections']; y, u = mats(q['q'][1]); assert (y.dot(u), u.dot(u)) == (10, 5); same('projections', u * y.dot(u) / u.dot(u), [mats(a)[0] for a in q['a']])
q = by['Markov chains']; P = mats(q['q'][1])[0]; s = (P - eye(2)).nullspace()[0]; s = s / sum(s); assert R(1, 5) * s[0] == R(3, 10) * s[1]; same('Markov chains', s, [mats(a)[0] for a in q['a']])
q = by['diagonalization']; A = mats(q['q'][1])[0]; assert A.subs(k, 0).is_diagonalizable() and not any(A.subs(k, v).is_diagonalizable() for v in (-3, -1, R(1, 2), 1, 7)); assert A - 2 * eye(2) == mats(q['w'][1])[0] and solve(A[0, 1], k) == [0] and q['a'][0] == 'only k = 0'; print('diagonalization      only k = 0, tried with 0 and five others')
q = by['least squares']; p = [tuple(int(c) for c in g.split(',')) for g in re.findall(r'\(([^)]*)\)', q['q'][1])]; A = Matrix([[1, a] for a, _ in p]); b = Matrix([c for _, c in p]); N, t = A.T * A, A.T * b; s = N.inv() * t; w = mats(q['w'][1].replace('[a;b]', '')); assert w == [N, t]
def fit(a): a = a.split('=')[1].replace(' ', ''); m = re.fullmatch(r'(?:(\d+)\+)?(\d*)x|(\d+)', a); return Matrix([int(m[3] or m[1] or 0), 0 if m[3] else int(m[2] or 1)])
same('least squares', s, [fit(a) for a in q['a']])
q = by['singular values']; A = mats(q['q'][1])[0]; assert A.T * A == mats(q['w'][0])[0] and set((A.T * A).eigenvals()) == {45, 5}; same('singular values', set(A.singular_values()), [set(nums(a)) for a in q['a']])
print(len(Q), 'questions'); assert len(Q) == len(by) == 11
