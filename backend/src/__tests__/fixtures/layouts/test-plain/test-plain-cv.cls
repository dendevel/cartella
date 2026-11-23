% A deliberately minimal one-column layout: implements every command of the
% CV part of the layout interface (docs/LAYOUTS.md) in the plainest way.
% Used by the tests; also a starting point for writing a new layout.
% SPDX-License-Identifier: AGPL-3.0-or-later
\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{test-plain-cv}[2026/11/15 Plain test layout]
\def\tp@lang{ngerman}
\DeclareOption{ngerman}{\def\tp@lang{ngerman}}
\DeclareOption{english}{\def\tp@lang{english}}
\ProcessOptions\relax
\LoadClass[a4paper,11pt]{article}
\RequirePackage[T1]{fontenc}
\RequirePackage[utf8]{inputenc}
\RequirePackage[english,ngerman]{babel}
\RequirePackage{xcolor}
\RequirePackage[margin=2cm]{geometry}
\AtBeginDocument{\expandafter\selectlanguage\expandafter{\tp@lang}}
\setlength{\parindent}{0pt}
\pagestyle{empty}

\newcommand{\cvsetlabel}[2]{\expandafter\def\csname tp@label@#1\endcsname{#2}}
\newcommand{\cvlabel}[1]{\csname tp@label@#1\endcsname}
\newcommand{\cvname}[2]{\def\tp@name{#1 #2}}
\newcommand{\cvdocumenttitle}[1]{\def\tp@title{#1}}
\newcommand{\cvphoto}[1]{}
\newenvironment{cvbody}{{\LARGE\tp@name\par}\tp@title\par}{}
\newcommand{\cvswitchcolumn}{}
\newcommand{\cvsection}[1]{\par\medskip{\large\bfseries\color{cartella-accent}#1\par}}
\newcommand{\cvgroup}[1]{\par\textbf{#1}\par}
\newenvironment{cvpersonal}{}{\par}
\newcommand{\cvpersonalrow}[2]{#1: #2\par}
\newcommand{\cvcontact}[2]{#1: #2\par}
\newenvironment{cvtimeline}{}{\par}
\newcommand{\cvemployer}[2]{#1\quad\textbf{#2}\par}
\newcommand{\cvposition}[4]{#1\quad #2 #3\par\ifx\relax#4\relax\else\begin{itemize}#4\end{itemize}\fi}
\newcommand{\cvdegree}[6]{#1\quad\textbf{#2}, #3 #4 #5 #6\par}
\newenvironment{cvdatedlist}{}{\par}
\newcommand{\cvdated}[3]{#1\quad #2 #3\par}
\newenvironment{cvlevels}[1]{}{\par}
\newcommand{\cvlevel}[3]{#1 (#2/#3)\par}
\newenvironment{cvlanguages}[1]{}{\par}
\newcommand{\cvlanguage}[6]{#1 #2 \ifnum0#5=1 \cvlabel{native}\fi\par}
\newenvironment{cvtags}{}{\par}
\newcommand{\cvtag}[1]{[#1] }
\newenvironment{cvinline}{}{\par}
\newcommand{\cvinlineitem}[1]{#1; }
\newenvironment{cvbullets}{\begin{itemize}}{\end{itemize}}
\endinput
