FROM mcr.microsoft.com/devcontainers/base:bookworm

# LaTeX environment (TeX Live) for the documents the backend generates
# (backend/src/templates/engine/simplehipstercv: paracol, fontawesome, raleway,
# smartdiagram, tikz ...) plus latexmk for LaTeX Workshop.
RUN set -eux; \
    export DEBIAN_FRONTEND=noninteractive; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
        latexmk \
        texlive-latex-recommended \
        texlive-latex-extra \
        texlive-fonts-recommended \
        texlive-fonts-extra \
        texlive-pictures \
        texlive-lang-german \
        texlive-lang-english \
        texlive-xetex \
        texlive-luatex; \
    apt-get clean; \
    rm -rf /var/lib/apt/lists/*; \
    latex --version; \
    latexmk --version
