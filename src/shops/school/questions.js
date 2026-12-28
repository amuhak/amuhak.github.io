// The first answer is the right one; scripts/school_check.py recomputes every line. Below "export default" this is plain JSON.
export default [
    {"k": "eigenvalues", "t": 60, "q": ["Find the eigenvalues of A.", "A = [4 1;2 3]"], "a": ["2, 5", "1, 6", "3, 4", "−2, −5"], "w": ["trace 7,  det 10", "λ^2 − 7λ + 10 = 0", "(λ − 2)(λ − 5) = 0"]},
    {"k": "rank", "t": 45, "q": ["A is a 5 × 7 matrix with rank 4.", "What is dim Nul A ?"], "a": ["3", "1", "4", "7"], "w": ["rank A + dim Nul A = 7", "7 − 4 = 3"]},
    {"k": "consistent systems", "t": 60, "q": ["For which h is this consistent?", "[1 −2 | 3;−2 4 | h]"], "a": ["h = −6", "h = 6", "h ≠ −6", "every h"], "w": ["row 2 + 2 · row 1", "[0 0 | h + 6]", "so h + 6 = 0"]},
    {"k": "linear maps", "t": 90, "q": ["T turns the plane 90° left, then", "flips it over the x_1 axis.", "What is its matrix?"], "a": ["[0 −1;−1 0]", "[0 1;1 0]", "[0 −1;1 0]", "[−1 0;0 1]"], "w": ["[1 0;0 −1] [0 −1;1 0]", "The first map goes on the right."]},
    {"k": "Leontief", "t": 120, "q": ["Find output x to meet demand d.", "C = [.2 .5;.4 .5]  d = [10;20]"], "a": ["[75;100]", "[22;34]", "[12;14]", "[100;75]"], "w": ["x = (I − C)^{−1} d", "[2.5 2.5;2 4] [10;20] = [75;100]"]},
    {"k": "determinants", "t": 60, "q": ["A is 3 × 3 and det A = 3.", "What is det( 2A^{−1} ) ?"], "a": ["{8/3}", "{2/3}", "24", "6"], "w": ["2 comes out of all 3 rows:", "2^3 det A^{−1} = 8 · {1/3}"]},
    {"k": "projections", "t": 75, "q": ["Project y onto the line through u.", "y = [1;8]  u = [2;1]"], "a": ["[4;2]", "[2;1]", "[−3;6]", "[20;10]"], "w": ["{y · u/u · u} u = {10/5} u = 2u"]},
    {"k": "Markov chains", "t": 90, "q": ["Find the steady state of P.", "P = [.8 .3;.2 .7]"], "a": ["[.6;.4]", "[.4;.6]", "[.5;.5]", "[.8;.2]"], "w": ["(P − I) q = 0", ".2 q_1 = .3 q_2 ,  q_1 + q_2 = 1"]},
    {"k": "diagonalization", "t": 60, "q": ["When can A be diagonalized?", "A = [2 k;0 2]"], "a": ["only k = 0", "every k", "only k ≠ 0", "never"], "w": ["λ = 2 twice, so we need", "dim Nul [0 k;0 0] = 2"]},
    {"k": "least squares", "t": 120, "q": ["Fit the best line to the points", "(0, 1)  (1, 0)  (2, 5)"], "a": ["y = 2x", "y = 1 + 2x", "y = 1 + x", "y = 2"], "w": ["A^T A x = A^T b", "[3 3;3 5] [a;b] = [6;10]", "a = 0,  b = 2"]},
    {"k": "singular values", "t": 120, "q": ["Find the singular values of A.", "A = [3 0;4 5]"], "a": ["√{45}, √{5}", "5, 3", "45, 5", "√{20}, √{5}"], "w": ["A^T A = [25 20;20 25]", "its eigenvalues are 45 and 5"]}
]
