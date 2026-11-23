% -----------------------------------------------------------------------------
% example-starter-cv.cls -- "Example: Starter" CV
%
% Part of Cartella. Copyright (C) 2026 dendevel.
% SPDX-License-Identifier: AGPL-3.0-or-later
%
% Implements the CV part of the Cartella layout interface, API version 1
% (docs/LAYOUTS.md, section 4). One column: a date column on the left and
% the content on the right.
% -----------------------------------------------------------------------------
\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{example-starter-cv}[2026/11/23 Example starter layout: CV]

% Cartella always passes exactly one of these two options.
\def\es@language{ngerman}
\DeclareOption{ngerman}{\def\es@language{ngerman}}
\DeclareOption{english}{\def\es@language{english}}
\DeclareOption*{\ClassWarning{example-starter-cv}{Unknown option `\CurrentOption'}}
\ProcessOptions\relax

\LoadClass[a4paper,10pt]{article}
\RequirePackage{example-starter}
\RequirePackage[a4paper, left=2cm, right=2cm, top=1.8cm, bottom=2cm]{geometry}

% Page number in the footer, using a label Cartella sends in the right language.
\def\@oddhead{}
\def\@oddfoot{\hfil{\small\color{cartella-muted}\cvlabel{page}~\thepage}}
\def\@evenhead{}\let\@evenfoot\@oddfoot

% --- Body and columns ----------------------------------------------------------------
% This layout declares "columns": ["main"], so Cartella sends every section
% after \cvswitchcolumn and the part before it is empty.
\newenvironment{cvbody}{\es@header}{}
\newcommand{\cvswitchcolumn}{}

\newcommand{\cvsection}[1]{%
  \par\addvspace{1em}%
  {\large\bfseries\color{cartella-accent}#1\par}\nobreak
  \vspace{-0.3em}%
  {\color{cartella-accent}\rule{\linewidth}{0.4pt}}\par\nobreak
}
\newcommand{\cvgroup}[1]{%
  \es@ifempty{#1}{}{\par\addvspace{0.3em}{\bfseries #1\par}\nobreak}}

% One row: <left column> (dates or a label), then the content.
\newlength{\es@datewidth}
\setlength{\es@datewidth}{2.8cm}
\newlength{\es@gap}
\setlength{\es@gap}{0.8em}
% \leavevmode starts the first line before any \color, so both boxes align
% on their first baseline.
\newcommand{\es@row}[2]{%
  \par\noindent
  \parbox[t]{\es@datewidth}{\leavevmode\raggedright\small\color{cartella-muted}#1}%
  \hspace{\es@gap}%
  \parbox[t]{\dimexpr\linewidth-\es@datewidth-\es@gap\relax}{\leavevmode\raggedright #2}%
  \par
}

% --- Personal data -----------------------------------------------------------------
\newenvironment{cvpersonal}{}{\par}
\newcommand{\cvpersonalrow}[2]{\es@row{#1}{#2}}
\newcommand{\cvcontact}[2]{\es@row{\es@contactlabel{#1}}{#2}}

% --- Experience and education --------------------------------------------------------
\newenvironment{cvtimeline}{}{\par}
\newcommand{\cvemployer}[2]{\es@row{#1}{\textbf{#2}}}
% #4 is a list of \item's, or empty.
\newcommand{\cvposition}[4]{%
  \es@row{#1}{%
    \es@join{\textit{#2}}{#3}%
    \es@ifempty{#4}{}{\begin{itemize}[nosep, leftmargin=1em, topsep=0.2em]#4\end{itemize}}}}
\newcommand{\cvdegree}[6]{%
  \es@row{#1}{%
    \textbf{#2}\par
    \es@line{\es@join{#3}{#4}}%
    \es@line{#5}%
    \es@ifempty{#6}{}{{\small\cvlabel{thesis}: \textit{#6}}\par}}}

% --- Certificates ------------------------------------------------------------------
\newenvironment{cvdatedlist}{}{\par}
\newcommand{\cvdated}[3]{%
  \es@row{#1}{#2\es@ifempty{#3}{}{\par{\small\color{cartella-muted}#3}}}}

% --- Levels (skills and languages) -------------------------------------------------
% The environment argument is the style, "dots" or "bars"; a level may be empty.
\def\es@style{dots}
\newcount\es@i
\newcommand{\es@dot}{\raisebox{0.1ex}{\large\textbullet}\hspace{0.1em}}
\newcommand{\es@meter@dots}[2]{%
  \es@i=0
  \loop\ifnum\es@i<#2
    \advance\es@i by 1
    \ifnum\es@i>#1 \textcolor{cartella-muted!40}{\es@dot}\else\textcolor{cartella-accent}{\es@dot}\fi
  \repeat}
\newlength{\es@barwidth}
\setlength{\es@barwidth}{3cm}
\newcommand{\es@meter@bars}[2]{%
  \textcolor{cartella-accent}{\rule{\dimexpr\es@barwidth*#1/#2\relax}{0.5em}}%
  \textcolor{cartella-muted!40}{\rule{\dimexpr\es@barwidth*\numexpr#2-#1\relax/#2\relax}{0.5em}}}
% \es@meter{<level>}{<max>}: nothing when the level is empty.
\newcommand{\es@meter}[2]{\es@ifempty{#1}{}{\csname es@meter@\es@style\endcsname{#1}{#2}}}

\newenvironment{cvlevels}[1]{\def\es@style{#1}}{\par}
\newcommand{\cvlevel}[3]{\es@row{\normalsize\color{black}#1}{\es@meter{#2}{#3}}}

\newenvironment{cvlanguages}[1]{\def\es@style{#1}}{\par}
% {name}{CEFR}{level}{max}{native 0/1}{note}
\newcommand{\cvlanguage}[6]{%
  \es@row{\normalsize\color{black}#1}{%
    \ifnum0#5=1 \cvlabel{native}\else\es@meter{#3}{#4}\es@ifempty{#2}{}{\quad #2}\fi
    \es@ifempty{#6}{}{\ {\small\color{cartella-muted}(#6)}}}}

% --- Other entry styles ------------------------------------------------------------
\newenvironment{cvtags}{\par\raggedright}{\par}
% Each command sits on its own line in main.tex: \ignorespaces drops the
% line break, which would otherwise add a space.
\newcommand{\cvtag}[1]{\colorbox{cartella-accent!12}{\small\strut #1}\hskip 0.3em plus 0.2em\relax\ignorespaces}

\newenvironment{cvinline}{\par\raggedright\def\es@sep{}}{\par}
\newcommand{\cvinlineitem}[1]{\es@sep#1\def\es@sep{\ \textperiodcentered\ }\ignorespaces}

\newenvironment{cvbullets}{\begin{itemize}[nosep, leftmargin=1.2em]}{\end{itemize}}

\endinput
