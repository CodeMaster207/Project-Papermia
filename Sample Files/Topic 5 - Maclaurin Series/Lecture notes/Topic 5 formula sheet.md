# Topic 5: Maclaurin series, formula sheet

## Definition

$$f(x)=\sum_{n=0}^{\infty}\frac{f^{(n)}(0)}{n!}x^n$$

## Standard series

| Function | Series | Valid for |
|---|---|---|
| $e^x$ | $1+x+\frac{x^2}{2!}+\frac{x^3}{3!}+\cdots$ | all $x$ |
| $\sin x$ | $x-\frac{x^3}{3!}+\frac{x^5}{5!}-\cdots$ | all $x$ |
| $\cos x$ | $1-\frac{x^2}{2!}+\frac{x^4}{4!}-\cdots$ | all $x$ |
| $\ln(1+x)$ | $x-\frac{x^2}{2}+\frac{x^3}{3}-\cdots$ | $-1<x\le1$ |
| $\frac{1}{1-x}$ | $1+x+x^2+\cdots$ | $\lvert x\rvert<1$ |

## Radius of convergence (ratio test)

$$L=\lvert x\rvert\lim_{n\to\infty}\left\lvert\frac{a_{n+1}}{a_n}\right\rvert,\qquad \text{converges when } L<1$$

## Lagrange remainder

$$R_n(x)=\frac{f^{(n+1)}(c)}{(n+1)!}x^{n+1},\quad c\text{ between }0\text{ and }x$$

## Common mistakes

- Forgetting the factorial in the denominator.
- Dropping the alternating signs in $\sin x$, $\cos x$ and $\ln(1+x)$.
- Stating a radius of convergence without checking the ratio test limit.
